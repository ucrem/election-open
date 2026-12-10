"""Replay the frozen Italian elections experiments without using destination turnout in predictions."""

import argparse
from collections import Counter, defaultdict
from contextlib import contextmanager
import csv
from dataclasses import dataclass
from datetime import date
from hashlib import sha256
from io import TextIOWrapper
import json
from pathlib import Path
import re
from urllib.request import Request, urlopen
from zipfile import ZipFile

import numpy as np

from pipeline.build_camera_2022 import normalize, read_municipalities
from pipeline.build_municipal_projection import fit_projection

ROOT = Path(__file__).resolve().parents[1]
CONFIG = ROOT / "docs/territorial-backtest/config.json"
MAP = ROOT / "public/data/v1/it/boundaries-2026.json"
TABLES = {
    "camera18.zip": (
        "Camera2018_livComune.txt", "cp1252",
        ("CIRCOSCRIZIONE", "COMUNE", "LISTA", "VOTI_LISTA", "COLLEGIOUNINOMINALE", None),
    ),
    "camera22.csv": (
        None, "utf-8-sig",
        ("CIRC-REG", "COMUNE", "DESCRLISTA", "VOTILISTA", "COLLUNINOM", None),
    ),
    "europe19.zip": (
        "europee-20190526.txt", "cp1252",
        ("REGIONE", "COMUNE", "LISTA", "VOTI_LISTA", None, "PROVINCIA"),
    ),
    "europe24.zip": (
        "Europee-20240609/EUROPEE_SCRUTINI&LISTE_ITALIA_LivComune.csv", "cp1252",
        ("DESCREGIONE", "DESCCOMUNE", "DESCLISTA", "NUMVOTI", None, "DESCPROVINCIA"),
    ),
}


@dataclass(frozen=True)
class Cohort:
    groups: list[str]
    seed: np.ndarray
    observed: np.ndarray
    origin_totals: np.ndarray
    target_totals: np.ndarray
    provinces: list[str]
    regions: list[str]
    leaders: list[set[int]]
    historical_ballots: list[Counter]
    new_lists: list[int]
    coverage: dict
    crosswalk: list[dict]
    exclusions: list[dict]


def verified_inputs(config, inputs_dir, download):
    inputs_dir.mkdir(parents=True, exist_ok=True)
    required = set(TABLES) | {"istat26.zip"}
    for name, (url, digest) in config["sources"].items():
        target = inputs_dir / name
        if not target.exists() and download and name in required:
            request = Request(url, headers={"User-Agent": "ElectionOpen backtest (public research)"})
            with urlopen(request, timeout=90) as response:
                data = response.read()
            if sha256(data).hexdigest() != digest:
                raise ValueError(f"{name}: downloaded bytes differ from the frozen source")
            target.write_bytes(data)
        if target.exists() and sha256(target.read_bytes()).hexdigest() != digest:
            raise ValueError(f"{name}: input differs from the frozen source")
        if name in required and not target.exists():
            raise FileNotFoundError(f"{target}: use --download to acquire the frozen source")


@contextmanager
def election_table(path, member, encoding):
    if member is None:
        with path.open(encoding=encoding, newline="") as stream:
            yield csv.DictReader(stream, delimiter=";")
    else:
        with ZipFile(path) as archive, TextIOWrapper(
            archive.open(member), encoding=encoding, newline=""
        ) as stream:
            yield csv.DictReader(stream, delimiter=";")


def region_name(value):
    name = normalize(re.sub(r" [1-4]$", "", value.strip()))
    aliases = {
        "TRENTINOALTOADIGESUDTIROL": "TRENTINOALTOADIGE",
        "TRENTINOALTOADIGESDTIROL": "TRENTINOALTOADIGE",
        "AOSTA": "VALLEDAOSTA",
    }
    return aliases.get(name, name)


def read_election(path, skipped):
    member, encoding, names = TABLES[path.name]
    region, town, party, votes, district, province = names
    totals = defaultdict(Counter)
    provinces = defaultdict(set)
    labels = defaultdict(set)
    seen = set()
    with election_table(path, member, encoding) as rows:
        expected = set(names) - {None}
        if not expected.issubset(rows.fieldnames or []):
            raise ValueError(f"{path.name}: unexpected header {rows.fieldnames}")
        for row in rows:
            key = (region_name(row[region]), normalize(row[town]))
            label = row[party].strip()
            outside = key[0] in skipped
            count = 0 if outside and not row[votes] else int(row[votes])
            input_key = (row[region], row[town], label, row[district] if district else "")
            if not all(key) or not label or count < 0 or input_key in seen:
                raise ValueError(f"{path.name}: invalid or duplicate input row {input_key}")
            seen.add(input_key)
            labels[key].add(row[town].strip())
            totals[key][label] += count
            if province:
                provinces[key].add(normalize(row[province]))
    return totals, provinces, labels


def named_groups(lists, index):
    grouped = {labels[index]: group for group, labels in lists.items() if labels[index]}
    expected = sum(bool(labels[index]) for labels in lists.values())
    if len(grouped) != expected:
        raise ValueError("A ballot is assigned to multiple tracking groups")
    return grouped


def vector(votes, labels, index_by_group):
    counts = np.zeros(len(index_by_group), dtype=np.int64)
    for label, amount in votes.items():
        counts[index_by_group[labels.get(label, "other")]] += amount
    if counts.sum() != votes.total():
        raise ValueError("Vote total changed during list mapping")
    return counts


def poll_target(config, groups):
    first = date.fromisoformat(config["pollWindow"]["startsOn"])
    cutoff = date.fromisoformat(config["pollWindow"]["cutoff"])
    if (cutoff - first).days != 20:
        raise ValueError("Expected an inclusive 21-day polling window")
    weighted = np.zeros(len(groups))
    institutes = set()
    for poll in config["polls"]:
        if not (
            first <= date.fromisoformat(poll["fieldworkEnd"])
            <= date.fromisoformat(poll["publishedAt"]) <= cutoff
        ) or poll["institute"] in institutes or poll["sample"] <= 0:
            raise ValueError(f"Poll outside frozen selection: {poll['institute']}")
        institutes.add(poll["institute"])
        shares = poll["listShares"]
        if set(shares) != set(groups[:-1]) or min(shares.values()) < 0 or sum(shares.values()) > 100:
            raise ValueError(f"Incomplete or invalid list vector: {poll['institute']}")
        vector_pct = [shares[group] for group in groups[:-1]] + [100 - sum(shares.values())]
        weighted += np.array(vector_pct) * poll["sample"]
    return weighted / weighted.sum()


def geography(inputs):
    boundaries = json.loads(MAP.read_bytes())
    archive = (inputs / "istat26.zip").read_bytes()
    if sha256(archive).hexdigest() != boundaries["inputSha256"]:
        raise ValueError("The Istat archive does not describe the repository boundary layer")
    province_regions = {item["id"]: item["regionId"] for item in boundaries["provinces"]}
    known_ids = {region_name(item["name"]): item["id"] for item in boundaries["regions"]}
    names, _ = read_municipalities(archive, province_regions)
    return known_ids, names


def scores(model, expected, actual, provinces, regions, groups, new_lists, leaders, percentiles):
    predicted_share = expected / expected.sum(axis=1)[:, None]
    actual_turnout = actual.sum(axis=1)
    actual_share = actual / actual_turnout[:, None]
    error = 100 * (predicted_share - actual_share)
    absolute = np.abs(error)
    eligible = [index for index, valid in enumerate(leaders) if valid]
    winners = np.isclose(
        predicted_share[:, :-1], predicted_share[:, :-1].max(axis=1)[:, None],
        atol=1e-12, rtol=0,
    )
    correct = sum(
        set(np.flatnonzero(winners[index])) == leaders[index] for index in eligible
    )

    def grouped_error(keys):
        by_group = defaultdict(lambda: np.zeros((2, len(groups))))
        for key, prediction, observed in zip(keys, expected, actual, strict=True):
            by_group[key][0] += prediction
            by_group[key][1] += observed
        rows = np.array(list(by_group.values()))
        shares = rows / rows.sum(axis=2)[:, :, None]
        return len(rows), float(np.abs(shares[:, 0] - shares[:, 1]).mean() * 100)

    n_provinces, province_mae = grouped_error(provinces)
    n_regions, region_mae = grouped_error(regions)
    return {
        "model": model,
        "municipalMAE": float(absolute.mean()),
        "municipalRMSE": float(np.sqrt(np.square(error).mean())),
        "voteWeightedMAE": float(np.average(absolute.mean(axis=1), weights=actual_turnout)),
        "provinceMAE": province_mae,
        "regionMAE": region_mae,
        "provinceCount": n_provinces,
        "regionCount": n_regions,
        "newListMAE": float(absolute[:, new_lists].mean()),
        "leaderAccuracy": correct / len(eligible),
        "leaderEligibleMunicipalities": len(eligible),
        "leaderTiesObserved": sum(len(leaders[index]) > 1 for index in eligible),
        "municipalities": len(expected),
        "absoluteErrorPercentiles": {
            str(percentile): float(np.percentile(absolute, percentile))
            for percentile in percentiles
        },
        "lists": {
            group: {
                "mae": float(absolute[:, index].mean()),
                "rmse": float(np.sqrt(np.square(error[:, index]).mean())),
                "bias": float(error[:, index].mean()),
                "voteWeightedMAE": float(np.average(absolute[:, index], weights=actual_turnout)),
                "p95": float(np.percentile(absolute[:, index], 95)),
            }
            for index, group in enumerate(groups)
        },
    }


def build_cohort(config, contest, source, destination, inputs, geo):
    settings = config[contest]
    skipped = {region_name(region) for region in settings["skipRegions"]}
    origin, _, origin_names = read_election(inputs / source, skipped)
    target, target_provinces, target_names = read_election(inputs / destination, skipped)
    groups = [*settings["lists"], "other"]
    indices = {group: index for index, group in enumerate(groups)}
    source_labels = named_groups(settings["lists"], 0)
    target_labels = named_groups(settings["lists"], 1)
    for expected, dataset in ((source_labels, origin), (target_labels, target)):
        observed_labels = set().union(*(row.keys() for row in dataset.values()))
        if missing := set(expected) - observed_labels:
            raise ValueError(f"Ballot labels absent from the source: {missing}")
    changes = {normalize(name) for name in settings["territorialChanges"]}
    all_origin = np.array([
        vector(votes, source_labels, indices) for key, votes in origin.items() if key[0] not in skipped
    ]).sum(axis=0)
    all_target = np.array([
        vector(votes, target_labels, indices) for key, votes in target.items() if key[0] not in skipped
    ]).sum(axis=0)
    regions_by_name, istat_aliases = geo
    crosswalk, exclusions = [], []
    source_rows, observed_rows, leaders, provinces, regions, historical_ballots = [], [], [], [], [], []
    for key in sorted(target.keys() | origin.keys()):
        region, town = key
        before = origin.get(key, Counter())
        after = target.get(key, Counter())
        origin_name_count = len(origin_names.get(key, ()))
        target_name_count = len(target_names.get(key, ()))
        if contest == "camera":
            matching = istat_aliases.get((regions_by_name.get(region), town), ())
            province = {str(code) for _, code in matching} if len(matching) == 1 else set()
        else:
            province = target_provinces.get(key, ())
        reason = None
        if region in skipped:
            reason = "outside list perimeter"
        elif town in changes:
            reason = "Istat territorial change"
        elif origin_name_count != 1 or target_name_count != 1:
            reason = "name unmatched or ambiguous"
        elif not before.total() or not after.total():
            reason = "zero valid list votes"
        elif len(province) != 1:
            reason = "province unmatched or ambiguous"
        if reason:
            exclusions.append({
                "region": region, "municipality": town, "reason": reason,
                "originVotes": before.total(), "targetVotes": after.total(),
                "targetInPerimeter": region not in skipped and bool(target_name_count),
            })
            continue
        region_province = region + "/" + next(iter(province))
        crosswalk.append({
            "region": region, "province": region_province, "origin": next(iter(origin_names[key])),
            "target": next(iter(target_names[key])), "originVotes": before.total(),
            "targetVotes": after.total(),
        })
        source_rows.append(vector(before, source_labels, indices))
        historical_ballots.append(before)
        observed_rows.append(vector(after, target_labels, indices))
        regions.append(region)
        provinces.append(region_province)
        highest = max(after.values())
        observed_leaders = {target_labels.get(label) for label, votes in after.items() if votes == highest}
        leaders.append({indices[group] for group in observed_leaders} if None not in observed_leaders else set())

    seed = np.array(source_rows)
    observed = np.array(observed_rows)
    new_lists = [indices[group] for group, (predecessor, _) in settings["lists"].items() if predecessor is None]
    coverage = {
        "matchedMunicipalities": len(seed),
        "targetMunicipalities": sum(key[0] not in skipped for key in target),
        "targetVotesMatched": int(observed.sum()),
        "targetVotesTotal": int(all_target.sum()),
        "originVotesMatched": int(seed.sum()),
        "originVotesTotal": int(all_origin.sum()),
        "excludedTargetByReason": dict(sorted(Counter(
            row["reason"] for row in exclusions if row["targetInPerimeter"]
        ).items())),
    }
    return Cohort(
        groups, seed, observed, all_origin, all_target, provinces, regions,
        leaders, historical_ballots, new_lists, coverage, crosswalk, exclusions,
    )


def experiment(config, contest, source, destination, inputs, geo):
    cohort = build_cohort(config, contest, source, destination, inputs, geo)
    groups, seed, observed = cohort.groups, cohort.seed, cohort.observed
    turnout = seed.sum(axis=1)
    observed_target = cohort.target_totals / cohort.target_totals.sum()
    baseline_shares = cohort.origin_totals / cohort.origin_totals.sum()
    ipf = config["ipf"]
    if (ipf["maxIterations"], ipf["maxAbsoluteColumnErrorVotes"]) != (500, 0.01):
        raise ValueError("The protocol parameters differ from the production IPF implementation")

    def fit(national):
        return fit_projection(seed + ipf["pseudocount"] * national, turnout, national)

    models = {"A": seed}
    national_targets = {"D": observed_target}
    if contest == "camera":
        poll = poll_target(config, groups)
        swing = np.maximum(0, seed / turnout[:, None] + poll - baseline_shares)
        models["B"] = swing / swing.sum(axis=1)[:, None] * turnout[:, None]
        models["C"] = fit(poll)
        national_targets["C"] = poll
    models["D"] = fit(observed_target)
    for model in models.values():
        np.testing.assert_allclose(model.sum(axis=1), turnout, atol=1e-7, rtol=0)
    result = {
        "groups": groups,
        "coverage": cohort.coverage,
        "nationalTargetsPct": {
            model: dict(zip(groups, 100 * values, strict=True))
            for model, values in national_targets.items()
        },
        "models": [
            scores(name, prediction, observed, cohort.provinces, cohort.regions, groups,
                   cohort.new_lists, cohort.leaders, config["percentiles"])
            for name, prediction in models.items()
        ],
    }
    return result, cohort.crosswalk, cohort.exclusions


def write_csv(path, rows):
    with path.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inputs", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--download", action="store_true")
    args = parser.parse_args()
    config_bytes = CONFIG.read_bytes()
    config = json.loads(config_bytes)
    verified_inputs(config, args.inputs, args.download)
    args.output.mkdir(parents=True, exist_ok=True)
    output = {"protocolSha256": sha256(config_bytes.replace(b"\r\n", b"\n")).hexdigest(), "experiments": {}}
    combined, parties = [], []
    geo = geography(args.inputs)
    for contest, first, last in (
        ("camera", "camera18.zip", "camera22.csv"),
        ("europe", "europe19.zip", "europe24.zip"),
    ):
        result, matches, exclusions = experiment(config, contest, first, last, args.inputs, geo)
        output["experiments"][contest] = result
        write_csv(args.output / f"{contest}-crosswalk.csv", matches)
        write_csv(args.output / f"{contest}-exclusions.csv", exclusions)
        for model in result["models"]:
            summary = {key: value for key, value in model.items() if not isinstance(value, dict)}
            combined.append({
                "contest": contest, **summary,
                **{f"absoluteErrorP{key}": value for key, value in model["absoluteErrorPercentiles"].items()},
            })
            parties.extend({"contest": contest, "model": model["model"], "list": key, **metrics}
                           for key, metrics in model["lists"].items())
    write_csv(args.output / "model-metrics.csv", combined)
    write_csv(args.output / "list-metrics.csv", parties)
    (args.output / "results.json").write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
