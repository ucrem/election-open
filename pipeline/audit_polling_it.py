"""Reproduce the Italian polling baseline and compare manually sourced benchmarks."""

import argparse
from collections import defaultdict
from datetime import timedelta
import json
import math
from pathlib import Path
from urllib.parse import urlsplit

from pipeline.build_municipal_projection import ALLIANCE, DATA, GROUPS, WINDOW_DAYS, poll_group
from pipeline.data_quality import iso_date, percent

METRIC = "national-party-vote-expressed"
LIST_SUBTOTALS = {
    "fdi-fi-lega": ("it-ir-04", "it-ir-20", "it-ir-41"),
    "pd-m5s-avs-europa": ("it-ir-29", "it-ir-63", "avs", "it-ir-47"),
}


def poll_set(polls, day, excluded=None, latest_only=True):
    start = day - timedelta(days=WINDOW_DAYS - 1)
    eligible = [
        poll for poll in sorted(polls, key=lambda row: (row["fieldworkEnd"], row["publishedAt"], row["documentId"]))
        if poll["pollster"] != excluded and iso_date(poll["publishedAt"]) <= day
        and start <= iso_date(poll["fieldworkEnd"]) <= day
    ]
    return list({poll["pollster"]: poll for poll in eligible}.values()) if latest_only else eligible


def averages(polls, weights, rows):
    weighted = defaultdict(list)
    for poll in polls:
        for key, share in rows(poll).items():
            weighted[key].append((share, weights(poll)))
    return {
        key: math.fsum(share * weight for share, weight in values) / math.fsum(weight for _, weight in values)
        for key, values in sorted(weighted.items())
    }


def party_rows(poll):
    return {row["partyId"]: row["share"] for row in poll["results"] if "partyId" in row}


def list_rows(poll):
    rows = party_rows(poll)
    avs = [row["share"] for row in poll["results"] if poll_group(row, poll["fieldworkEnd"]) == ALLIANCE]
    if len(avs) == 1:
        rows["avs"] = avs[0]
    return rows


def projection_rows(poll):
    rows = defaultdict(float)
    for result in poll["results"]:
        rows[poll_group(result, poll["fieldworkEnd"])] += result["share"]
    if set(rows) != set(GROUPS):
        return {}
    total = sum(rows.values())
    return {key: value * 100 / total for key, value in rows.items()}


def subtotal_rows(poll):
    rows = projection_rows(poll)
    return {
        name: math.fsum(rows[key] for key in members)
        for name, members in LIST_SUBTOTALS.items()
    } if rows else {}


def differences(base, candidate, thresholds):
    delta = {key: base[key] - candidate[key] for key in sorted(base.keys() & candidate.keys())}
    absolute = {key: abs(value) for key, value in delta.items()}
    if not absolute:
        return None
    maximum = max(absolute.values())
    low, medium, high = thresholds
    return {
        "n": len(delta), "meanSigned": math.fsum(delta.values()) / len(delta),
        "mae": math.fsum(absolute.values()) / len(delta),
        "rmsd": math.sqrt(math.fsum(value**2 for value in delta.values()) / len(delta)),
        "maxAbsolute": maximum,
        "byList": {
            key: {
                "electionOpen": base[key], "benchmark": candidate[key], "delta": value, "absolute": absolute[key],
                "band": "contained" if absolute[key] < low else "watch" if absolute[key] < medium
                else "investigate" if absolute[key] <= high else "specific-review",
            } for key, value in delta.items()
        },
    }


def checked_benchmark(entry):
    start, end, retrieved = (iso_date(entry[key]) for key in ("windowStart", "windowEnd", "retrievedOn"))
    url = urlsplit(entry["sourceUrl"])
    if (
        entry["metric"] != METRIC or entry["country"] != "IT" or not start <= end <= retrieved
        or url.scheme != "https" or not url.netloc or not entry["source"].strip()
        or not entry["method"].strip() or not entry["reuse"].strip()
        or not entry["shares"] or not all(map(percent, entry["shares"].values()))
    ):
        raise ValueError(f"Invalid source, dates, vote basis or percentage: {entry!r}")
    return start, end


def compare_benchmarks(entries, variants, day, thresholds, max_days):
    series = defaultdict(list)
    start = day - timedelta(days=WINDOW_DAYS - 1)
    for entry in entries:
        first, end = checked_benchmark(entry)
        overlap = (min(day, end) - max(start, first)).days + 1
        compatible = abs((end - day).days) <= max_days and overlap >= 7
        series[entry["source"]].append({
            "windowEnd": end.isoformat(), "windowStart": first.isoformat(), "sourceUrl": entry["sourceUrl"],
            "retrievedOn": entry["retrievedOn"], "method": entry["method"], "reuse": entry["reuse"],
            "overlapDays": max(0, overlap), "eligible": compatible,
            "comparisons": {
                name: differences(result, entry["shares"], thresholds) for name, result in variants.items()
            } if compatible else {},
        })
    return dict(series)


def replay_next_survey(polls, day):
    """Compare past-only estimates with a later survey to measure internal stability."""
    diagnostics = {}
    for mode in ("sample", "equal"):
        errors = defaultdict(list)
        reached = 0

        def weight(poll):
            return poll["sampleSize"] if mode == "sample" else 1

        for observed in polls:
            published = iso_date(observed["publishedAt"])
            if published > day:
                continue
            available = poll_set(polls, published - timedelta(days=1))
            if len(available) < 2:
                continue
            expected = averages(available, weight, list_rows)
            actual = list_rows(observed)
            counts = defaultdict(int)
            for poll in available:
                for key in list_rows(poll):
                    counts[key] += 1
            common = {key for key in expected.keys() & actual.keys() if counts[key] >= 2}
            if common:
                reached += 1
            for key in common:
                errors[key].append(expected[key] - actual[key])

        def summarize(values):
            return {
                "n": len(values),
                "mae": math.fsum(map(abs, values)) / len(values),
                "rmse": math.sqrt(math.fsum(error**2 for error in values) / len(values)),
            } if values else {"n": 0}

        diagnostics[mode] = {
            "surveysWithOverlap": reached,
            "pooled": summarize([error for values in errors.values() for error in values]),
            "byList": {key: summarize(values) for key, values in sorted(errors.items())},
        }
    return diagnostics


def measure(polls, day, entries=(), thresholds=(0.5, 1, 2), max_days=4):
    selected = poll_set(polls, day)
    sample = lambda poll: poll["sampleSize"]
    equal = lambda _poll: 1

    def recency(poll):
        return 2 ** (-(day - iso_date(poll["fieldworkEnd"])).days / 7)

    weights = {
        "baseline": sample, "equal-pollsters": equal, "recency-7-day": recency,
        "sample-and-recency-7-day": lambda poll: sample(poll) * recency(poll),
    }
    scenarios = {name: (selected, weight) for name, weight in weights.items()}
    scenarios["sample-all-waves"] = (poll_set(polls, day, latest_only=False), sample)
    variants = {name: averages(cohort, weight, list_rows) for name, (cohort, weight) in scenarios.items()}
    removals = {}
    for poll in selected:
        house = poll["pollster"]
        remaining = poll_set(polls, day, excluded=house)
        removals[house] = {
            "lists": averages(remaining, sample, list_rows),
            "subtotals": averages(remaining, sample, subtotal_rows),
        }
    return {
        "cutoff": day.isoformat(),
        "diagnosticThresholdsPp": thresholds,
        "ballots": [{key: poll[key] for key in ("documentId", "pollster", "sampleSize", "questionType", "fieldworkEnd", "publishedAt")} for poll in selected],
        "baselineRegisteredParties": averages(selected, sample, party_rows),
        "listVariants": variants,
        "subtotals": {name: averages(cohort, weight, subtotal_rows) for name, (cohort, weight) in scenarios.items()},
        "weightShares": {
            name: {
                house: math.fsum(weight(poll) for poll in cohort if poll["pollster"] == house)
                / math.fsum(map(weight, cohort))
                for house in sorted({poll["pollster"] for poll in cohort})
            }
            for name, (cohort, weight) in scenarios.items()
        },
        "listContributors": {key: [poll["documentId"] for poll in selected if key in list_rows(poll)] for key in variants["baseline"]},
        "leaveOnePollsterOut": removals,
        "benchmarks": compare_benchmarks(entries, variants, day, thresholds, max_days),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--as-of", type=iso_date)
    parser.add_argument("--data-dir", type=Path, default=DATA)
    parser.add_argument("--benchmarks", type=Path)
    parser.add_argument("--thresholds", type=float, nargs=3, default=(0.5, 1, 2), metavar=("LOW", "MEDIUM", "HIGH"))
    parser.add_argument("--max-cutoff-days", type=int, default=4)
    args = parser.parse_args()
    if not 0 <= args.thresholds[0] < args.thresholds[1] < args.thresholds[2] or args.max_cutoff_days < 0:
        parser.error("Provide three increasing nonnegative thresholds and a nonnegative cutoff difference")
    current = json.loads((args.data_dir / "national-polls.json").read_bytes())["polls"]
    archive = json.loads((args.data_dir / "national-polls-history.json").read_bytes())["polls"]
    day = args.as_of or max(iso_date(poll["publishedAt"]) for poll in current)
    # Historical comparisons may use archived publications already public at the cutoff.
    polls = current
    if day < min(iso_date(poll["publishedAt"]) for poll in current):
        polls = list({poll["documentId"]: poll for poll in [*archive, *current]}.values())
    entries = json.loads(args.benchmarks.read_bytes()) if args.benchmarks else []
    result = measure(polls, day, entries, args.thresholds, args.max_cutoff_days)
    combined = list({poll["documentId"]: poll for poll in [*archive, *current]}.values())
    result["nextSurveyReplay"] = replay_next_survey(combined, day)
    print(json.dumps(result, ensure_ascii=True, indent=2))


if __name__ == "__main__":
    main()
