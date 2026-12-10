"""Compare territorial estimators on frozen cohorts and provisional extra targets."""

import argparse
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
from urllib.request import urlopen

import numpy as np

from pipeline.backtest_territorial import (
    CONFIG,
    TABLES,
    build_cohort,
    election_table,
    geography,
    poll_target,
    region_name,
    scores,
    verified_inputs,
    write_csv,
)
from pipeline.build_camera_2022 import normalize
from pipeline.build_municipal_projection import fit_projection

RESEARCH = CONFIG.with_name("research-config.json")
TURNOUT_FIELDS = {
    "camera18.zip": ("ELETTORI", "VOTANTI"),
    "camera22.csv": ("ELETTORITOT", "VOTANTITOT"),
    "europe19.zip": ("ELETTORI", "VOTANTI"),
    "europe24.zip": ("ELETTORI", "VOTANTI"),
}


def normalize_rows(values):
    return values / values.sum(axis=1, keepdims=True)


def fit_diagnostics(seed, turnout, target):
    """Record the production stopping rule and independently check the final fit."""
    allocation = seed.copy()
    goal = target * turnout.sum()
    for iteration in range(1, 501):
        allocation *= np.divide(
            goal, allocation.sum(axis=0), out=np.zeros_like(goal), where=goal > 0,
        )
        allocation *= (turnout / allocation.sum(axis=1))[:, None]
        residual = float(np.max(np.abs(allocation.sum(axis=0) - goal)))
        if residual < 0.01:
            result = fit_projection(seed, turnout, target)
            np.testing.assert_array_equal(allocation, result)
            return result, iteration, residual
    raise ValueError("IPF initialization did not converge")


def donor_profiles(cohort, settings, turnout, power):
    """Use published historical ballots as geographic proxies only."""
    profiles = np.ones_like(cohort.seed, dtype=float)
    for group, donors in settings.items():
        position = cohort.groups.index(group)
        if position not in cohort.new_lists:
            raise ValueError(f"{group} has an observed prior ballot")
        counts = np.array([sum(ballots[label] for label in donors) for ballots in cohort.historical_ballots])
        if counts.sum() == 0:
            raise ValueError(f"{group}: donor names absent from the source")
        local_share = counts / turnout
        geographic = (local_share / (counts.sum() / turnout.sum())) ** power
        geographic /= np.average(geographic, weights=turnout)
        profiles[:, position] = 0.5 + 0.5 * geographic
    return profiles


def estimates(cohort, target, settings, analysis):
    seed = cohort.seed.astype(float)
    turnout = seed.sum(axis=1)
    local = seed / turnout[:, None]
    original = cohort.origin_totals / cohort.origin_totals.sum()
    raw_swing = normalize_rows(np.maximum(0, local + target - original))
    proportional = (turnout / turnout.mean())[:, None] * target
    donor = proportional * donor_profiles(cohort, settings, turnout, 1)
    deviations = local - original
    limit = np.quantile(np.abs(deviations), analysis["deviationQuantile"], axis=0)
    reliability = turnout / (turnout + analysis["shrinkageVotes"])
    regularized = np.maximum(0, target + reliability[:, None] * np.clip(deviations, -limit, limit))
    prior = analysis["numericalFloor"] * target
    yield "A", seed, None, None
    yield "B", raw_swing * turnout[:, None], None, None
    variants = {
        "B_rebalanced": (raw_swing + prior) * turnout[:, None],
        "C": seed + target,
        "D": seed + proportional,
        "E": seed + donor,
        "F": ((1 - analysis["nationalBlend"]) * raw_swing + analysis["nationalBlend"] * target) * turnout[:, None],
        "G": (regularized + prior) * turnout[:, None],
        "E_concentrated": seed + proportional * donor_profiles(cohort, settings, turnout, 2),
    }
    for name, start in variants.items():
        fitted, iterations, residual = fit_diagnostics(start, turnout, target)
        yield name, fitted, iterations, residual


def municipal_turnout(path, crosswalk, side):
    member, encoding, names = TABLES[path.name]
    region, town, _, _, district, _ = names
    electorate, voters = TURNOUT_FIELDS[path.name]
    ordered_keys = [(row["region"], normalize(row[side])) for row in crosswalk]
    keys = set(ordered_keys)
    districts = defaultdict(dict)
    with election_table(path, member, encoding) as rows:
        for row in rows:
            key = region_name(row[region]), normalize(row[town])
            if key not in keys:
                continue
            block = row[district] if district else ""
            counts = int(row[electorate]), int(row[voters])
            if districts[key].setdefault(block, counts) != counts:
                raise ValueError(f"{path.name}: inconsistent turnout for {key} {block}")
    if districts.keys() != keys:
        raise ValueError(f"{path.name}: turnout data does not cover the crosswalk")

    sizes, rates = [], []
    for key in ordered_keys:
        counts = districts[key].values()
        voters_count = sum(voted for _, voted in counts)
        electorate_count = sum(registered for registered, _ in counts)
        valid = all(0 <= voted <= registered and registered > 0 for registered, voted in counts)
        sizes.append(electorate_count if valid else np.nan)
        rates.append(voters_count / electorate_count if valid else np.nan)
    return np.array(sizes), np.array(rates)


def errors_by_group(cohort, scenario, name, prediction, turnout_bands):
    turnout = cohort.seed.sum(axis=1)
    observed_turnout = cohort.observed.sum(axis=1)
    absolute = 100 * np.abs(normalize_rows(prediction) - normalize_rows(cohort.observed))
    sizes = np.digitize(turnout, [500, 2000, 10000])
    turnout_change = np.digitize(observed_turnout / turnout, [0.8, 0.95, 1.05])
    for factor, labels in (
        ("origin_valid_votes_band", sizes),
        ("valid_votes_ratio_band", turnout_change),
        ("region", np.array(cohort.regions)),
        *turnout_bands,
    ):
        for value in np.unique(labels):
            if value == -1:
                continue
            mask = labels == value
            yield {
                "scenario": scenario, "model": name, "factor": factor, "band": str(value),
                "municipalities": int(mask.sum()), "mae": float(absolute[mask].mean()),
                "maeNewLists": float(absolute[mask][:, cohort.new_lists].mean()),
            }


def supplemental_inputs(settings, inputs, download):
    for name, (url, digest) in settings["sources"].items():
        path = inputs / name
        if not path.exists() and download:
            with urlopen(url, timeout=30) as response:
                body = response.read()
            if sha256(body).hexdigest() != digest:
                raise ValueError(f"Supplemental source changed: {name}")
            path.write_bytes(body)
        if sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError(f"Supplemental source has unexpected bytes: {name}")


def compare(config, analysis, inputs, output):
    metrics, detail, lists, national = [], [], [], []
    geo = geography(inputs)
    for contest, first, last in (
        ("camera", "camera18.zip", "camera22.csv"),
        ("europe", "europe19.zip", "europe24.zip"),
    ):
        cohort = build_cohort(config, contest, first, last, inputs, geo)
        electorate, origin_rate = municipal_turnout(inputs / first, cohort.crosswalk, "origin")
        _, destination_rate = municipal_turnout(inputs / last, cohort.crosswalk, "target")
        rate_change = 100 * (destination_rate - origin_rate)
        turnout_bands = (
            ("origin_electorate_band", np.where(
                np.isfinite(electorate), np.digitize(electorate, [500, 2000, 10000]), -1,
            )),
            ("turnout_rate_change_pp_band", np.where(
                np.isfinite(rate_change), np.digitize(rate_change, [-15, -5, 0, 5]), -1,
            )),
        )
        known = cohort.target_totals / cohort.target_totals.sum()
        targets = {f"{contest}_national_result": known}
        if contest == "camera":
            targets["camera_frozen_polls"] = poll_target(config, cohort.groups)
            targets["camera_expanded_polls"] = poll_target(
                {**config, "polls": [*config["polls"], *analysis["additionalPolls"]]},
                cohort.groups,
            )
        else:
            targets["europe_pre_election_poll"] = poll_target(
                analysis["europePollTarget"], cohort.groups,
            )
        for scenario, target in targets.items():
            turnout = cohort.seed.sum(axis=1)
            for name, prediction, iterations, residual in estimates(cohort, target, analysis["donors"][contest], analysis):
                np.testing.assert_allclose(prediction.sum(axis=1), turnout, atol=1e-7, rtol=0)
                result = scores(name, prediction, cohort.observed, cohort.provinces, cohort.regions,
                                cohort.groups, cohort.new_lists, cohort.leaders, config["percentiles"])
                achieved = prediction.sum(axis=0) / prediction.sum()
                error = 100 * (achieved - target)
                actual_error = 100 * (achieved - known)
                metrics.append({
                    "scenario": scenario,
                    **{key: value for key, value in result.items() if not isinstance(value, dict)},
                    "p95": result["absoluteErrorPercentiles"]["95"],
                    "ipfIterations": iterations, "maxNationalResidualVotes": residual,
                    "maxTargetErrorPp": float(np.max(np.abs(error))),
                    "nationalActualMAEPp": float(np.abs(actual_error).mean()),
                })
                detail.extend(errors_by_group(cohort, scenario, name, prediction, turnout_bands))
                lists.extend(
                    {"scenario": scenario, "model": name, "list": party, **values}
                    for party, values in result["lists"].items()
                )
                national.extend({
                    "scenario": scenario, "model": name, "list": party,
                    "requestedPct": 100 * target[i], "achievedPct": 100 * achieved[i],
                    "observedPct": 100 * known[i],
                } for i, party in enumerate(cohort.groups))
    for name, rows in (("models", metrics), ("subgroups", detail), ("lists", lists), ("national", national)):
        write_csv(output / f"research-{name}.csv", rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inputs", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--download", action="store_true")
    args = parser.parse_args()
    frozen = json.loads(CONFIG.read_bytes())
    analysis = json.loads(RESEARCH.read_bytes())
    verified_inputs(frozen, args.inputs, args.download)
    supplemental_inputs(analysis, args.inputs, args.download)
    args.output.mkdir(parents=True, exist_ok=True)
    compare(frozen, analysis, args.inputs, args.output)


if __name__ == "__main__":
    main()
