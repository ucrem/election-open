"""Reproduce the numeric audit from saved ElectionOpen JSON responses; Python standard library only."""

import argparse
from collections import Counter, defaultdict
import csv
from datetime import date, timedelta
import gzip
import hashlib
import json
import math
from pathlib import Path
import re
import unicodedata


ROOT = Path(__file__).resolve().parents[2]
COMMON = ["it-ir-04", "it-ir-29", "it-ir-63", "it-ir-20", "it-ir-78", "avs", "it-ir-41", "it-ir-47"]
METHODS = ["sample", "uniform", "sqrt", "recency7", "sample_recency7", "cap35"]
ORIENTATION_START = {
    "it-ir-04": "2024-12-17", "it-ir-05": "2026-08-08", "it-ir-20": "2024-12-17",
    "it-ir-29": "2024-12-17", "it-ir-41": "2024-12-17", "it-ir-47": "2026-11-07",
    "it-ir-51": "2025-02-16", "it-ir-52": "2025-09-04", "it-ir-56": "2025-05-15",
    "it-ir-63": "2024-12-17", "it-ir-74": "2025-06-28", "it-ir-78": "2026-06-14",
}


def load(path):
    return json.loads(path.read_bytes())


def normalized(text):
    return re.sub("[^A-Z0-9]", "", unicodedata.normalize("NFKD", text).upper())


ALIASES = load(Path(__file__).with_name("pollster-aliases-production.json"))
LISTS = load(ROOT / "data/it/electoral-lists.json")


def house(poll):
    key = normalized(poll["pollster"])
    return ALIASES.get(key, key)


def option(row, day):
    if "partyId" in row:
        return row["partyId"]
    key = normalized(row["label"])
    for identifier, entry in LISTS.items():
        if entry["validFrom"] <= day <= entry.get("validThrough", "9999") and key in entry["aliases"]:
            return identifier
    return None


def order(poll):
    return poll["fieldworkEnd"], poll["publishedAt"], poll["documentId"]


def pick(rows, day, excluded=None, window=21):
    end = day.isoformat()
    start = (day - timedelta(days=window - 1)).isoformat()
    selected = {}
    for poll in sorted(rows, key=order):
        key = house(poll)
        if key != excluded and poll.get("averagePolicy", "eligible") == "eligible":
            if start <= poll["fieldworkEnd"] <= poll["publishedAt"] <= end:
                selected[key] = poll
    return list(selected.values())


def weights(polls, day, method):
    result = {}
    for poll in polls:
        size = poll["sampleSize"]
        age = (day - date.fromisoformat(poll["fieldworkEnd"])).days
        recency = 2 ** (-age / 7)
        result[poll["documentId"]] = dict(zip(METHODS, [size, 1, math.sqrt(size), recency, size * recency, size]))[method]
    divisor = sum(result.values())
    return {key: value / divisor for key, value in result.items()}


def cap(weights_by_poll, cap_share):
    if not weights_by_poll:
        return {}
    cap_share = max(cap_share, 1 / len(weights_by_poll))
    remaining = dict(weights_by_poll)
    allocated = {}
    while remaining:
        scale = (1 - sum(allocated.values())) / sum(remaining.values())
        largest = max(remaining, key=remaining.get)
        if remaining[largest] * scale <= cap_share + 1e-12:
            allocated.update({key: value * scale for key, value in remaining.items()})
            break
        allocated[largest] = cap_share
        del remaining[largest]
    return allocated


def observed(poll):
    rows = poll["results"]
    return {option(row, poll["fieldworkEnd"]): row["share"] for row in rows
            if option(row, poll["fieldworkEnd"]) is not None}


def estimate(polls, day, method):
    contributors = defaultdict(dict)
    study_weights = weights(polls, day, method)
    for poll in polls:
        for key, share in observed(poll).items():
            contributors[key][poll["documentId"]] = share
    estimates = {}
    for key, rows in contributors.items():
        total = sum(study_weights[doc] for doc in rows)
        local = {doc: study_weights[doc] / total for doc in rows}
        if method == "cap35":
            local = cap(local, 0.35)
        estimates[key] = {
            "share": sum(rows[doc] * w for doc, w in local.items()),
            "weights": local,
            "kishContributingStudies": 1 / sum(w*w for w in local.values()),
        }
    return estimates


def distances(deltas):
    return {
        "n": len(deltas),
        "bias": sum(deltas) / len(deltas),
        "mae": sum(map(abs, deltas)) / len(deltas),
        "rmse": math.sqrt(sum(x*x for x in deltas) / len(deltas)),
        "maxAbs": max(map(abs, deltas)),
    } if deltas else {"n": 0}


def replay(history, leave_house_out=False):
    errors = {method: [] for method in METHODS}
    surveys = []
    for target in sorted(history, key=lambda p: p["publishedAt"]):
        if target.get("averagePolicy", "eligible") != "eligible":
            continue
        day = date.fromisoformat(target["publishedAt"]) - timedelta(days=1)
        cohort = pick(history, day, excluded=house(target) if leave_house_out else None)
        actual = observed(target)
        baselines = estimate(cohort, day, "sample")
        common = set(COMMON) & set(actual) & {k for k, v in baselines.items() if len(v["weights"]) >= 2}
        if not common:
            continue
        surveys.append(target["documentId"])
        for method in METHODS:
            predictions = estimate(cohort, day, method)
            errors[method].extend(predictions[key]["share"] - actual[key] for key in common)
    return {"studies": surveys, "errors": {k: distances(v) for k, v in errors.items()}}


def group(row, day, groups):
    key = option(row, day)
    if key in groups:
        return key
    label = normalized(row["label"])
    if key in {"it-ir-51", "it-ir-52"} or ("AZIONE" in label and "CENTRO" in label) or "ITALIAVIVA" in label:
        return "centre-lists"
    return "other"


def projection(polls, groups, day):
    grouped = {}
    for poll in polls:
        tally = Counter()
        for row in poll["results"]:
            tally[group(row, poll["fieldworkEnd"], groups)] += row["share"]
        if set(tally) == set(groups):
            grouped[poll["documentId"]] = {key: val * 100 / tally.total() for key, val in tally.items()}
    cohort = pick([poll for poll in polls if poll["documentId"] in grouped], day)
    sample_weights = weights(cohort, day, "sample")
    return {"docs": sorted(sample_weights), "targets":
            {key: sum(grouped[doc][key] * w for doc, w in sample_weights.items()) for key in groups}}


def hamilton(values, total):
    quotas = [value * total / sum(values) for value in values]
    seats = [math.floor(quota) for quota in quotas]
    for i in sorted(range(len(values)), key=lambda i: -(quotas[i] - seats[i]))[:total - sum(seats)]:
        seats[i] += 1
    return seats


def orientations(polls, party_details):
    categories = ["left", "centre", "right", "unclassified"]
    groups = {"left": "left", "centre-left": "left", "centre": "centre",
              "centre-right": "right", "right": "right"}
    counts = dict.fromkeys(categories, 0)
    if len(polls) < 2:
        return None
    for poll in polls:
        total = sum(row["share"] for row in poll["results"])
        day = poll["fieldworkEnd"]
        for row in poll["results"]:
            key = option(row, day)
            alignment = party_details.get(key, {}).get("alignment", {})
            if key in ORIENTATION_START and day >= ORIENTATION_START[key] and not alignment.get("historical"):
                category = groups.get(alignment.get("position"), "unclassified")
            else:
                category = LISTS.get(key, {}).get("bloc", "unclassified")
            counts[category] += poll["sampleSize"] * row["share"] / total
    display = hamilton(list(counts.values()), 1000)
    return {key: value / 10 for key, value in zip(categories, display)}


def historical_dates(history, ledger):
    if not ledger.exists():
        return None
    with ledger.open(encoding="utf-8-sig", newline="") as entries:
        date_overrides = {
            int(r["id_pubblico"]): r["fine_PCM"] for r in csv.DictReader(entries)
            if r["ambito"] != "regionale" and r["fine_PCM"] and r["fine_PCM"] != r["fine_campo_sito"]
        }
    alternative = [{**p, "fieldworkEnd": date_overrides.get(p["documentId"], p["fieldworkEnd"])} for p in history]
    deltas = []
    for raw in sorted({p["publishedAt"] for p in history}):
        day = date.fromisoformat(raw)
        old = estimate(pick(history, day), day, "sample")
        new = estimate(pick(alternative, day), day, "sample")
        for key in old.keys() & new.keys():
            first, second = old[key]["share"], new[key]["share"]
            if abs(first - second) > 1e-8:
                deltas.append({"date": raw, "option": key, "original": first, "replay": second,
                               "absPp": abs(first - second)})
    return {"fieldworkEndOverrides": date_overrides, "deltas": sorted(deltas, key=lambda x: (-x["absPp"], x["date"], x["option"]))}


def compare_html_timeline(path, timeline):
    html = path.read_text(encoding="utf-8")
    pattern = r'self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)'
    payload = "".join(json.loads(m.group(1)) for m in re.finditer(pattern, html))
    match = re.search(r'"timeline":', payload)
    if match is None:
        raise ValueError("Timeline payload not found")
    rendered, _ = json.JSONDecoder().raw_decode(payload[match.end():].lstrip())
    deltas = []
    key_mismatches = 0
    for day in rendered:
        expected = timeline[day["date"]]
        key_mismatches += len(expected.keys() ^ day["shares"].keys())
        deltas.extend(abs(value - expected[key]["share"]) for key, value in day["shares"].items() if key in expected)
    return {"dates": len(rendered), "values": len(deltas), "optionKeyMismatches": key_mismatches,
            "maxAbsPp": max(deltas)}


def demo_replay(demo):
    diffs = []
    count_errors = []
    window = demo["method"]["windowDays"]
    for point in demo["series"]:
        end = date.fromisoformat(point["date"])
        start = (end - timedelta(days=window - 1)).isoformat()
        cohort = [p for p in demo["polls"] if start <= p["fieldworkEnd"] <= p["publishedAt"] <= point["date"]]
        total = sum(p["sampleSize"] for p in cohort)
        if len(cohort) != point["pollCount"]:
            count_errors.append(point["date"])
        for i, published in enumerate(point["shares"]):
            estimate = sum(p["sampleSize"] * p["shares"][i] for p in cohort) / total
            diffs.append(abs(round(estimate, 4) - published))
    return {"synthetic": demo["kind"] == "synthetic", "dates": len(demo["series"]),
            "values": len(diffs), "countErrors": count_errors, "maxAbsPp": max(diffs)}


def chart_diagnostics(history_timeline, history, latest, day):
    previous_date = day - timedelta(days=30)
    previous = estimate(pick(history, previous_date), previous_date, "sample")
    current = estimate(latest, day, "sample")
    ranked = sorted(current, key=lambda key: -current[key]["share"])
    leaders = [key for key in ranked if key in previous][:6]
    latest_by_list = defaultdict(list)
    for poll in latest:
        for key, share in observed(poll).items():
            latest_by_list[key].append((poll["pollster"], share))
    by_list = {}
    for key, shares in latest_by_list.items():
        values = [share for _, share in shares]
        by_list[key] = {"institutes": shares, "spreadPp": max(values) - min(values)}
    by_month = dict.fromkeys((f"{day.year - (month > day.month)}-{month:02}" for month in range(1, 13)), 0)
    first = min(history_timeline)
    by_month.setdefault(first[:7], 0)
    for poll in history:
        if first <= poll["publishedAt"] <= day.isoformat() and poll.get("averagePolicy", "eligible") == "eligible":
            by_month[poll["publishedAt"][:7]] += 1
    change = {}
    for key in ranked:
        distinct = []
        for _, points in sorted(history_timeline.items()):
            point = points.get(key)
            if point and (not distinct or distinct[-1]["weights"].keys() != point["weights"].keys()):
                distinct.append(point)
        if len(distinct) >= 2:
            change[key] = distinct[-1]["share"] - distinct[-2]["share"]
    return {"previousDate": previous_date.isoformat(), "change30DaysPp": {
        key: current[key]["share"] - previous[key]["share"] for key in leaders},
        "spreadByOption": by_list, "eligiblePublicationsByMonth": dict(sorted(by_month.items())),
        "lastDistinctComparisonsPp": change}


def file_inventory(data, history):
    exact = defaultdict(list)
    for poll in history:
        fingerprint = (house(poll), poll["fieldworkStart"], poll["fieldworkEnd"], poll["sampleSize"],
                       tuple(sorted((normalized(r["label"]), r["share"]) for r in poll["results"])))
        exact[fingerprint].append(poll["documentId"])
    ids = Counter(p["documentId"] for p in history)
    return {
        "historyCount": len(history),
        "historyDuplicateIds": [k for k, n in ids.items() if n > 1],
        "exactMatchingWaves": [ids for ids in exact.values() if len(ids) > 1],
        "invalidDates": [p["documentId"] for p in history if not p["fieldworkStart"] <= p["fieldworkEnd"] <= p["publishedAt"]],
        "ballotSums": {p["documentId"]: round(sum(r["share"] for r in p["results"]), 3) for p in history},
        "sha256": {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in data.iterdir() if p.is_file()},
    }
def programs(data):
    catalog = load(data / "programs.json")["records"]
    parties = load(data / "party-details.json")["parties"]
    votes = load(data / "program-parliamentary-votes.json")
    law_index = load(ROOT / "data/it/program-approved-laws.json")
    raw_votes = [vote for records in votes["records"].values() for vote in records]
    return {
        "records": len(catalog),
        "byScope": dict(Counter(r["scope"] for r in catalog)),
        "byScopeAndStatus": dict(Counter(f"{r['scope']}/{r['status']}" for r in catalog)),
        "byActor": dict(Counter(r["actor"] for r in catalog if r["scope"] == "party")),
        "sourceKinds": dict(Counter(s["kind"] for r in catalog for s in r["sources"])),
        "recordsMissingSource": [r["id"] for r in catalog if not r["sources"]],
        "commitmentRecords": sum("commitment" in r for r in catalog),
        "parties": len(parties),
        "profileFields": dict(Counter(key for r in parties.values() for key in r)),
        "approvedLawIndex": len(law_index["laws"]),
        "lawsWithVotes": len(votes["records"]),
        "voteCount": len(raw_votes),
        "voteStages": dict(Counter(f"{v['chamber']}/{v['stage']}" for v in raw_votes)),
        "voteTotals": sum("totals" in v for v in raw_votes),
        "voteGroupBreakdown": sum(bool(v.get("groups")) for v in raw_votes),
        "voteIndividualBreakdown": sum(bool(v.get("individualVotes")) for v in raw_votes),
        "missingVoteSources": [v["act"] for v in raw_votes if not v.get("source")],
        "individualCountMismatches": [
            {"act": v["act"], "choice": choice} for v in raw_votes
            for choice, ids in v.get("individualVotes", {}).items()
            if len(set(ids)) != len(ids) or len(ids) != v.get("totals", {}).get(choice)
        ],
        "invalidVotePersonIndices": sum(
            not 0 <= idx < len(votes["people"]) for v in raw_votes
            for ids in v.get("individualVotes", {}).values() for idx in ids
        ),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path, help="directory with the standard public file names")
    parser.add_argument("--benchmarks", type=Path, default=Path(__file__).with_name("benchmarks.json"))
    parser.add_argument("--polls-html", type=Path, help="optionally compare against the serialized live trend")
    args = parser.parse_args()
    data = args.data
    current = load(data / "national-polls.json")["polls"]
    historic = load(data / "national-polls-history.json")["polls"]
    history = list({p["documentId"]: p for p in historic + current}.values())
    summary = load(data / "municipal-projection-summary.json")
    municipalities = load(data / "municipal-projection.json")["municipalities"]
    day = date.fromisoformat(max(p["publishedAt"] for p in current))
    catchment = pick(current, day)
    by_method = {method: estimate(catchment, day, method) for method in METHODS}
    baseline = by_method["sample"]
    benchmark_rows = load(args.benchmarks) if args.benchmarks.exists() else []
    benchmark = {}
    for source in benchmark_rows:
        deltas = {key: baseline[key]["share"] - share for key, share in source["shares"].items() if key in baseline}
        reference = date.fromisoformat(source["edition"])
        same_day = estimate(pick(history, reference), reference, "sample")
        aligned = {key: same_day[key]["share"] - share for key, share in source["shares"].items() if key in same_day}
        benchmark[source["source"]] = {"deltaPp": deltas, **distances(list(deltas.values())),
                                        "alignedEditionDeltaPp": aligned, "alignedEditionMetrics": distances(list(aligned.values()))}
    cutoff = date.fromisoformat(summary["asOf"])
    static_polls = [p for p in history if p["documentId"] > 0]
    map_replay = projection(static_polls, summary["groups"], cutoff)
    not_expressed = [
        p for p in history if p.get("nonExpressedKind") == "undecided-and-abstention"
        and p.get("nonExpressedBase") != "intending-to-vote" and p["nonExpressedShare"] is not None
    ]
    not_expressed = pick(not_expressed, day)
    seats = {n: dict(zip(summary["groups"], hamilton(summary["targets"], n))) for n in (400, 200)}
    figures = {
        "asOf": day.isoformat(),
        "selected": [{k: p[k] for k in ("documentId", "pollster", "sampleSize", "publishedAt", "fieldworkEnd", "questionType")} for p in catchment],
        "national": by_method,
        "nationalTotalOfIdentifiedOptions": sum(entry["share"] for entry in baseline.values()),
        "leaveOneHouseOut": {house(p): {
            key: row["share"]-baseline[key]["share"]
            for key, row in estimate(pick(current, day, excluded=house(p)), day, "sample").items()
            if key in baseline
        } for p in catchment},
        "windows": {n: list(p["documentId"] for p in pick(current, day, window=n)) for n in (7, 14, 21, 28, 35)},
        "currentTimeline": {d: estimate(pick(current, date.fromisoformat(d)), date.fromisoformat(d), "sample")
                            for d in sorted({p["publishedAt"] for p in current})},
        "historicalTimeline": {d: estimate(pick(history, date.fromisoformat(d)), date.fromisoformat(d), "sample")
                               for d in sorted({p["publishedAt"] for p in history if p.get("averagePolicy","eligible") == "eligible"})},
        "previous30": estimate(pick(history, day - timedelta(days=30)), day - timedelta(days=30), "sample"),
        "unexpressed": {"docs": [p["documentId"] for p in not_expressed],
                         "share": sum(p["sampleSize"] * p["nonExpressedShare"] for p in not_expressed)
                         / sum(p["sampleSize"] for p in not_expressed) if len(not_expressed) >= 2 else None},
        "comparators": benchmark,
        "mapReplay": {**map_replay, "maxAbsDifference": max(
            abs(expected - map_replay["targets"][key]) for key, expected in zip(summary["groups"], summary["targets"])),
                      "sameDocs": summary["polls"] == map_replay["docs"]},
        "mapLiveCounterfactual": projection(current, summary["groups"], day),
        "orientations": orientations(catchment, load(data / "party-details.json")["parties"]),
        "historicalFieldworkDateReplay": historical_dates(history, Path(__file__).with_name("riscontro-rilevazioni.csv")),
        "sameMunicipalPlainAndGzip": gzip.decompress((data / "municipal-projection.json.gz").read_bytes())
                                      == (data / "municipal-projection.json").read_bytes(),
        "municipalCoverage": {"rows": len(municipalities), "uniqueIds": len({m["id"] for m in municipalities}),
                              "withProjection": sum("projected" in m for m in municipalities)},
        "simplifiedSeats": seats,
        "syntheticDemo": demo_replay(load(data / "national-demo.json")),
        "inventory": {**file_inventory(data, history),
                      "currentCount": len(current), "downloadHistoryCount": len(historic)},
        "programs": programs(data),
        "replayPriorSurveys": replay(history),
        "replayHeldOutHouse": replay(history, leave_house_out=True),
    }
    figures["chartDiagnostics"] = chart_diagnostics(figures["historicalTimeline"], history, catchment, day)
    if args.polls_html:
        figures["renderedTrendParity"] = compare_html_timeline(args.polls_html, figures["historicalTimeline"])
    print(json.dumps(figures, ensure_ascii=True, indent=2))


if __name__ == "__main__":
    main()
