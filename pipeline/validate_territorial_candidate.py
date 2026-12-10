"""Validate the fixed territorial blend on the earlier Camera election."""

import argparse
from collections import Counter, defaultdict
import csv
from decimal import Decimal
import gzip
import json
from pathlib import Path

import numpy as np

from pipeline.backtest_territorial import Cohort, scores
from pipeline.research_territorial import RESEARCH, estimates, supplemental_inputs

HOLDOUT = RESEARCH.with_name("holdout-2018.json")


def votes(path):
    results = defaultdict(Counter)
    geography = {}
    with gzip.open(path, "rt", encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            m = row["geometry_id"]
            if not m or row["territorial_status"] != "projected_to_2021_geometry":
                raise ValueError(f"{path}: unexpected territorial basis")
            geography[m] = row["region"], row["province"]
            votes = int(row["votes"])
            if votes < 0:
                raise ValueError(f"{path}: negative votes")
            results[m][row["party_std"]] += votes
    return results, geography


def fold_ballot(counts, groups):
    return [counts[name] for name in groups[:-1]] + [
        counts.total() - sum(counts[name] for name in groups[:-1]),
    ]


def cohort_for(groups, before, after, geo, historical_proxy):
    eligible = sorted(set(before) & set(after))
    eligible = [m for m in eligible if before[m].total() > 0 and after[m].total() > 0]
    if historical_proxy:
        before = {
            m: Counter({**before[m], "Forza Italia": before[m][historical_proxy], historical_proxy: 0})
            for m in eligible
        }
    x = np.array([fold_ballot(before[m], groups) for m in eligible])
    y = np.array([fold_ballot(after[m], groups) for m in eligible])
    leaders = [
        {groups.index(name) for name, count in after[m].items()
         if count == max(after[m].values()) and name in groups[:-1]}
        if all(name in groups[:-1] for name, count in after[m].items() if count == max(after[m].values()))
        else set()
        for m in eligible
    ]
    additions = [groups.index(name) for name in ("Liberi e Uguali", "+Europa")]
    if not historical_proxy:
        additions.append(groups.index("Forza Italia"))
    return Cohort(
        groups, x, y, x.sum(axis=0), y.sum(axis=0),
        ["/".join(geo[m]) for m in eligible], [geo[m][0] for m in eligible],
        leaders, [before[m] for m in eligible], additions, {}, [], [],
    )


def independent_blend(ballots, shares, blend):
    """Check fit and initialization with Decimal and row-normalization factors."""
    rows = [[Decimal(int(item)) for item in row] for row in ballots]
    targets = [Decimal(str(share)) for share in shares]
    totals = [sum(row) for row in rows]
    national = [sum(column) / sum(totals) for column in zip(*rows, strict=True)]
    fraction = Decimal(str(blend))
    seeds = []
    for row, total in zip(rows, totals, strict=True):
        shifted = [max(0, count / total + target - prior)
                   for count, target, prior in zip(row, targets, national, strict=True)]
        seeds.append([
            (1 - fraction) * value / sum(shifted) + fraction * target
            for value, target in zip(shifted, targets, strict=True)
        ])
    correction = [Decimal(int(target > 0)) for target in targets]
    desired = [target * sum(totals) for target in targets]
    for _ in range(500):
        fitted = []
        for seed, total in zip(seeds, totals, strict=True):
            weighted = [a * b for a, b in zip(seed, correction, strict=True)]
            fitted.append([value * total / sum(weighted) for value in weighted])
        columns = [sum(column) for column in zip(*fitted, strict=True)]
        if max(abs(x - y) for x, y in zip(columns, desired, strict=True)) < Decimal("0.01"):
            return np.array(fitted, dtype=float)
        correction = [
            factor * goal / current if goal else Decimal(0)
            for factor, goal, current in zip(correction, desired, columns, strict=True)
        ]
    raise ValueError("Independent fit did not converge")


def validate_structure(prediction, cohort, target, iterations):
    if not np.isfinite(prediction).all() or np.any(prediction < 0):
        raise ValueError("Invalid local forecast")
    original = cohort.seed.sum(axis=1)
    np.testing.assert_allclose(prediction.sum(axis=1), original, atol=1e-7, rtol=0)
    if iterations is not None:
        np.testing.assert_allclose(prediction.sum(axis=0), target * original.sum(), atol=0.01, rtol=0)
    for level in (cohort.provinces, cohort.regions):
        grouped = defaultdict(lambda: np.zeros(len(target)))
        for key, row in zip(level, prediction, strict=True):
            grouped[key] += row
        np.testing.assert_allclose(sum(grouped.values()), prediction.sum(axis=0), atol=1e-7, rtol=0)


def evaluate(inputs, config, research):
    before, _ = votes(inputs / "electio-2013.csv.gz")
    after, geo = votes(inputs / "electio-2018.csv.gz")
    groups = [*config["shares"], "other"]
    shares = np.array([*config["shares"].values(), 100 - sum(config["shares"].values())]) / 100
    report, stress = {}, []
    for label, proxy in config["crosswalks"].items():
        cohort = cohort_for(groups, before, after, geo, proxy)
        summary = {}
        for name, prediction, iterations, residual in estimates(cohort, shares, {}, research):
            validate_structure(prediction, cohort, shares, iterations)
            if name in {"A", "B", "B_rebalanced", "C", "D", "F", "G"}:
                result = scores(name, prediction, cohort.observed, cohort.provinces, cohort.regions,
                                groups, cohort.new_lists, cohort.leaders, [50, 95])
                summary[name] = {key: result[key] for key in (
                    "municipalMAE", "voteWeightedMAE", "provinceMAE", "regionMAE", "newListMAE",
                    "leaderAccuracy", "municipalities",
                )}
            if name == "F":
                # Compare the implementation on the whole earlier election, independently.
                independent = independent_blend(cohort.seed, shares, research["nationalBlend"])
                np.testing.assert_allclose(prediction, independent, atol=1e-7, rtol=1e-10)
        report[label] = summary
        for points in (-5, -2, 2, 5):
            moved = shares.copy()
            moved[groups.index("Lega")] += points / 100
            moved[groups.index("M5S")] -= points / 100
            prediction, iterations, residual = next(
                (prediction, iterations, residual)
                for name, prediction, iterations, residual in estimates(cohort, moved, {}, research) if name == "F"
            )
            validate_structure(prediction, cohort, moved, iterations)
            stress.append({
                "crosswalk": label,
                "pointsToLegaFromM5s": points,
                "municipalMAE": scores("F", prediction, cohort.observed, cohort.provinces, cohort.regions,
                                       groups, cohort.new_lists, cohort.leaders, [50, 95])["municipalMAE"],
                "nationalResidualVotes": residual,
            })
    return {
        "originMunicipalities": len(before), "destinationMunicipalities": len(after),
        "groups": groups, "targetPct": (100 * shares).tolist(), "results": report, "stress": stress,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inputs", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--download", action="store_true")
    args = parser.parse_args()
    args.inputs.mkdir(parents=True, exist_ok=True)
    config = json.loads(HOLDOUT.read_bytes())
    research = json.loads(RESEARCH.read_bytes())
    supplemental_inputs(config, args.inputs, args.download)
    result = evaluate(args.inputs, config, research)
    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
