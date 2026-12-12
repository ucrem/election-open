"""Replay the preserved ideology histogram and generate the candidate diff."""

import argparse
import hashlib
import json
import re
import unicodedata
from collections import defaultdict
from datetime import date, timedelta
from functools import reduce
from operator import add
from pathlib import Path
from urllib.request import urlopen

DOCS = Path(__file__).resolve().parent
DATA = DOCS.parents[1] / "data" / "it"
AREAS = ("left", "centre", "right", "unclassified")
CENTRE_BANDS = ((4.0, 6.0), (4.5, 5.5), (3.5, 6.5))


def load(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def get_input(directory, metadata, name, download):
    path = directory / name
    if not path.exists() and download:
        url = metadata.get("downloadOverrides", {}).get(name, metadata["url"] + name)
        with urlopen(url, timeout=45) as response:
            payload = response.read()
        if hashlib.sha256(payload).hexdigest() != metadata["sha256"][name]:
            raise ValueError(f"SHA-256 mismatch for {name}")
        path.write_bytes(payload)
    if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest() != metadata["sha256"][name]:
        raise ValueError(f"Missing file or SHA-256 mismatch for {path}")
    return load(path)


def key(text):
    return re.sub("[^A-Z0-9]", "", unicodedata.normalize("NFKD", text).upper())


def rank(poll):
    return poll["fieldworkEnd"], poll["publishedAt"], poll["documentId"]


def select(polls, day, pollster_aliases):
    first = (date.fromisoformat(day) - timedelta(days=20)).isoformat()
    cohort = {}
    for poll in sorted(polls, key=rank):
        if (poll.get("averagePolicy", "eligible") == "eligible"
                and first <= poll["fieldworkEnd"] <= day and poll["publishedAt"] <= day):
            name = key(poll["pollster"])
            cohort[pollster_aliases.get(name, name)] = poll
    return tuple(cohort.values())


def active(rule, day):
    return (not rule["from"] or rule["from"] <= day) and (
            not rule["through"] or day <= rule["through"])


def old_id(row, day, lists):
    if row.get("partyId"):
        return row["partyId"]
    alias = key(row["label"])
    return next((id for id, entry in lists.items()
                 if entry["validFrom"] <= day <= entry.get("validThrough", "9999-12-31")
                 and alias in entry["aliases"]), None)


def new_id(row, aliases, subjects):
    id = row.get("partyId") or aliases.get(key(row["label"]))
    return id if subjects.get(id, {}).get("kind") != "coalition" else None


def classify_old(id, day, rules):
    return next((rule["macroarea"] for rule in rules.get(id, ()) if active(rule, day)),
                "unclassified")


def classify_new(id, day, subjects):
    return next((rule["macroarea"] for rule in subjects.get(id, {}).get("attributions", ())
                 if rule["validity"]["scope"] == "national" and active(rule["validity"], day)),
                "unclassified")


def rounded(values):
    total = reduce(add, values.values(), 0.0)
    ticks = [values[area] / total * 1000 for area in AREAS]
    integers = [int(x) for x in ticks]
    order = sorted(range(len(AREAS)), key=lambda idx: (-(ticks[idx] - integers[idx]), idx))
    for idx in order[:1000 - sum(integers)]:
        integers[idx] += 1
    return [x / 10 for x in integers]


def band(score, low, high):
    return "left" if score < low else "right" if score > high else "centre"


def compute(cohort, classify, scenario_overlays):
    v1, v2 = (dict.fromkeys(AREAS, 0.0) for _ in range(2))
    diagnostics = [dict.fromkeys(AREAS, 0.0) for _ in scenario_overlays]
    mass = defaultdict(float)
    moves = defaultdict(float)
    sample = sum(poll["sampleSize"] for poll in cohort)
    for poll in cohort:
        total = reduce(add, (row["share"] for row in poll["results"]), 0.0)
        assigned = set()
        for row in poll["results"]:
            id, before, after = classify(row, poll["fieldworkEnd"])
            if id is not None:
                if id in assigned:
                    raise ValueError(f"Duplicate subject {id} in ballot {poll['documentId']}")
                assigned.add(id)
            value = row["share"] / total * poll["sampleSize"]
            v1[before] += value
            v2[after] += value
            if id:
                mass[id] += value * 100 / sample
            if before != after:
                moves[(id or row["label"], before, after)] += value * 100 / sample
            for index, overlay in enumerate(scenario_overlays):
                area = overlay.get(id, after) if after != "unclassified" else after
                diagnostics[index][area] += value
    for result in (v1, v2, *diagnostics):
        if abs(sum(result.values()) - sample) > 1e-8:
            raise ValueError("Full expressed-vote denominator mismatch")

    return dict(
        sample=sample, polls=[poll["documentId"] for poll in cohort],
        legacy=rounded(v1), candidate=rounded(v2),
        legacyExact=[v1[area] * 100 / sample for area in AREAS],
        candidateExact=[v2[area] * 100 / sample for area in AREAS],
        diagnostics=[{"shown": rounded(result), "exact": [result[area] * 100 / sample for area in AREAS]}
                     for result in diagnostics],
        moves=[dict(id=id, old=old, new=new, points=points)
               for (id, old, new), points in sorted(moves.items())],
    ), mass


def cohort_invariants(cohort):
    ballots = {str(poll["documentId"]): dict(
        rows=poll["results"], sample=poll["sampleSize"], fieldworkEnd=poll["fieldworkEnd"],
        coalition=poll.get("coalitionComposition"), separateQuestion=poll.get("coalitionBallot"),
    ) for poll in cohort}
    return hashlib.sha256(json.dumps(ballots, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def replay(directory, metadata, download):
    top = load(DATA / "political-orientation-v2.json")
    legacy = load(DOCS / "storico-v1.json")
    subjects = top["subjects"]
    historical = get_input(directory, metadata, "national-polls-history.json", download)["polls"]
    current = get_input(directory, metadata, "national-polls.json", download)["polls"]
    get_input(directory, metadata, "poll-rectifications.json", download)
    lists = load(DATA / "electoral-lists.json")
    pollster_aliases = load(DATA / "pollster-aliases.json")
    aliases = {alias: id for id, subject in subjects.items() for alias in subject["aliases"]}
    ches = load(DOCS / "risposte-ches-2024-italia.json")["units"]
    scores = {unit["unit"]: unit["lrgen"]["mean"] for unit in ches}
    matched = {id: subject["ches2024Unit"] for id, subject in subjects.items() if "ches2024Unit" in subject}
    if set(matched.values()) != set(scores) - {849}:
        raise ValueError("Incorrect CHES 2024 crosswalk")
    overlays = [{id: band(scores[code], low, high) for id, code in matched.items()}
                for low, high in CENTRE_BANDS]
    range_start = date.fromisoformat(metadata["rangeStart"])
    cutoff = metadata["asOf"]

    def classify(row, day):
        before = old_id(row, day, lists)
        after = new_id(row, aliases, subjects)
        return after, classify_old(before, day, legacy["rules"]), classify_new(after, day, subjects)

    days, diagnostics, actual = {}, {}, {}
    for offset in range((date.fromisoformat(cutoff) - range_start).days + 1):
        day = (range_start + timedelta(days=offset)).isoformat()
        pool = current if day == cutoff else historical
        cohort = select(pool, day, pollster_aliases)
        if len(cohort) >= 2:
            result, mass = compute(cohort, classify, overlays)
            days[day] = {key: result[key] for key in ("sample", "polls", "legacy", "candidate")}
            diagnostics[day] = result["diagnostics"]
            if day == cutoff:
                actual = {**result, "cohortInputSha256": cohort_invariants(cohort), "mass": mass}
    if {day: result["legacy"] for day, result in days.items()} != legacy["days"]:
        raise ValueError("The archived v1 results did not reproduce on every day")

    differences = []
    for poll in sorted({p["documentId"]: p for p in historical + current}.values(), key=rank):
        for row in poll["results"]:
            day = poll["fieldworkEnd"]
            before = old_id(row, day, lists)
            after, prior, proposed = classify(row, day)
            if before != after or prior != proposed:
                differences.append(dict(poll=poll["documentId"], fieldworkEnd=day,
                                        label=row["label"], share=row["share"],
                                        oldId=before, newId=after, oldArea=prior, newArea=proposed))
    alternatives = []
    for index, (lower, upper) in enumerate(CENTRE_BANDS):
        changes = [dict(id=id, old=overlays[0][id], new=area, points=actual["mass"].get(id, 0.0))
                   for id, area in sorted(overlays[index].items()) if overlays[0][id] != area]
        daily_delta = [[level - base for level, base in zip(items[index]["exact"], items[0]["exact"])]
                       for items in diagnostics.values()]
        alternatives.append(dict(
            inclusiveCentre=[lower, upper], changes=changes,
            actual=actual["diagnostics"][index],
            changedDays=sum(any(abs(delta) > 1e-8 for delta in row) for row in daily_delta),
            maxAbsolutePoints=[max(abs(row[i]) for row in daily_delta) for i in range(len(AREAS))],
        ))
    threshold_results = dict(
        areas=AREAS, asOf=cutoff, candidate=actual["candidate"], sample=actual["sample"],
        days=len(days), scenarios=alternatives,
        units=[dict(unit=code, id=next((id for id,v in matched.items() if v == code), None),
                    lrgen=score, assignments=[band(score, *limits) for limits in CENTRE_BANDS])
               for code,score in scores.items()],
    )
    return dict(
        publication=metadata["publicationId"], reconstructedWith=top["methodVersion"],
        areas=AREAS, asOf=cutoff, days=days, actual=actual,
        ballotsAffected=differences,
    ), threshold_results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="directory with pinned ElectionOpen snapshots")
    parser.add_argument("--download", action="store_true", help="retrieves missing original snapshots")
    parser.add_argument("--output", type=Path, default=DOCS)
    args = parser.parse_args()
    args.input.mkdir(parents=True, exist_ok=True)
    args.output.mkdir(parents=True, exist_ok=True)
    report, diagnostics = replay(args.input, load(DOCS / "input-storico.json"), args.download)
    write(args.output / "diff-storico.json", report)
    write(args.output / "sensibilita.json", diagnostics)
    print(f"{len(report['days'])} days, {len(report['ballotsAffected'])} changed ballot rows")


if __name__ == "__main__":
    main()
