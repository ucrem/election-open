"""Replay the three published territorial projection cohorts and aggregations."""
import argparse
from datetime import date
import json
from pathlib import Path
import re
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "audit-2026-12-09"))
from reproduce import group, normalized, pick  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]


def read(directory, filename):
    return json.loads((directory / filename).read_bytes())


def extract(path):
    html = path.read_text(encoding="utf-8")
    decoder = json.JSONDecoder()
    for chunk in re.findall(r"self\.__next_f\.push\((\[.*?\])\)</script>", html):
        value = json.loads(chunk)
        if len(value) != 2 or not isinstance(value[1], str):
            continue
        marker = '"municipalProjection":'
        start = value[1].find(marker)
        if start >= 0:
            return decoder.raw_decode(value[1], start + len(marker))[0]
    raise ValueError(f"No rendered projection in {path}")


def target_shares(groups, polls, use_live_alias):
    aliases = read(ROOT / "data/it", "projection-groups.json")["centre-lists"]
    result = np.zeros(len(groups))
    lookup = {group_id: index for index, group_id in enumerate(groups)}
    for poll in polls:
        votes = np.zeros(len(groups))
        for row in poll["results"]:
            party = group(row, poll["fieldworkEnd"], groups)
            if use_live_alias and any(
                normalized(row["label"]) == normalized(alias["label"])
                and poll["fieldworkEnd"] >= alias["validFrom"] for alias in aliases
            ):
                party = "centre-lists"
            votes[lookup[party]] += row["share"]
        result += votes / votes.sum() * poll["sampleSize"]
    return result * 100 / sum(poll["sampleSize"] for poll in polls)


def replay(area, baseline, geography):
    targets = np.asarray(area["fit"]["targets"])
    factor = np.asarray(area["fit"]["factors"])
    ids = list(baseline["municipalities"])
    raw = np.array([baseline["municipalities"][key] for key in ids])
    estimates = (raw[:, 1:] + targets) * factor
    estimates *= (raw[:, 0] / estimates.sum(axis=1))[:, None]
    provinces = dict(baseline["areas"])
    province_of = np.asarray([provinces[int(key)] for key in ids])
    regions = {item["id"]: item["regionId"] for item in geography["provinces"]}
    region_of = np.asarray([regions[code] for code in province_of])
    errors = {}
    for level, membership in [("regions", region_of), ("provinces", province_of)]:
        expected = area[level]
        assert set(expected) == {str(value) for value in membership}
        errors[level] = 0.0
        for code, record in expected.items():
            totals = estimates[membership == int(code)].sum(axis=0)
            shares = totals / totals.sum() * 100
            errors[level] = max(errors[level], float(np.max(np.abs(shares - record["projected"]["shares"]))))
            assert record["projected"]["id"] == area["groups"][np.argmax(shares)]
    errors["national"] = float(np.max(np.abs(estimates.sum(axis=0) / raw[:, 0].sum() * 100 - targets * 100)))
    errors["municipalTurnout"] = float(np.max(np.abs(estimates.sum(axis=1) - raw[:, 0])))
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("capture", type=Path)
    folder = parser.parse_args().capture
    current = read(folder, "national-polls.json")["polls"]
    history = {p["documentId"]: p for p in read(folder, "national-polls-history.json")["polls"]}
    baseline = read(folder, "municipal-votes-2022.json")
    geography = read(folder, "boundaries-2026.json")
    archived = read(folder, "municipal-projection-summary.json")
    archived_targets = target_shares(archived["groups"], [history[key] for key in archived["polls"]], False)
    archive_difference = np.max(np.abs(archived_targets - archived["targets"]))
    assert archive_difference < 0.00006
    print("Archived", archived["polls"], float(archive_difference))
    for page in ("it", "en", "it__latest-poll", "en__latest-poll"):
        data = extract(folder / (page + ".html"))
        assert data["ballotsSha256"] == baseline["ballotsSha256"]
        assert data["geographySha256"] == baseline["geographySha256"]
        latest_view = "latest-poll" in page
        cohort = [max(current, key=lambda p: (p["publishedAt"], p["fieldworkEnd"], p["documentId"]))] if latest_view else pick(current, date.fromisoformat(data["asOf"]))
        assert sorted(p["documentId"] for p in cohort) == data["polls"]
        error = float(np.max(np.abs(target_shares(data["groups"], cohort, True) - data["targets"])))
        assert error < 1e-10
        result = replay(data, baseline, geography)
        assert max(result.values()) < 1e-6
        print(page, data["polls"], "national input error", error, "fit errors", result)


if __name__ == "__main__":
    main()
