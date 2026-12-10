"""Independent coalition replay from captured public downloads."""
import argparse
from csv import DictWriter
from datetime import date
from decimal import Decimal
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "audit-2026-12-09"))
from reproduce import normalized, pick  # noqa: E402


def read(directory, filename):
    return json.loads((directory / filename).read_bytes())


def rows_for(polls):
    for poll in polls:
        composition = poll["coalitionComposition"]
        sides = {normalized(label): side for side in ("centreLeft", "centreRight") for label in composition[side]}
        labels = {normalized(row["label"]) for row in poll["results"]}
        if (
            len(labels) != len(poll["results"])
            or not sides.keys() <= labels
            or len(sides) != sum(len(composition[side]) for side in ("centreLeft", "centreRight"))
        ):
            raise ValueError(f"Unmatched or repeated list for {poll['documentId']}")
        total = sum(Decimal(str(row["share"])) for row in poll["results"])
        if abs(total - 100) > Decimal("0.21"):
            raise ValueError(f"Unexpected ballot denominator for {poll['documentId']}")
        for row in poll["results"]:
            yield {
                "documentId": poll["documentId"], "pollster": poll["pollster"],
                "fieldworkEnd": poll["fieldworkEnd"], "publishedAt": poll["publishedAt"],
                "questionType": poll["questionType"], "assignment": sides.get(normalized(row["label"]), "unassigned"),
                "list": row["label"], "originalShare": row["share"], "total": total,
                "sample": poll["sampleSize"], "source": composition["source"],
            }


def totals(rows):
    denominator = sum({row["documentId"]: row["sample"] for row in rows}.values())
    shares = {
        group: sum(
            Decimal(str(row["originalShare"])) * 100 * row["sample"] / row["total"]
            for row in rows if row["assignment"] == group
        ) / denominator
        for group in ("centreLeft", "centreRight", "unassigned")
    }
    return {"sample": denominator, **{key: float(value) for key, value in shares.items()}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("capture", type=Path)
    parser.add_argument("--csv", type=Path)
    parser.add_argument("--history-csv", type=Path)
    args = parser.parse_args()
    polls = read(args.capture, "national-polls.json")["polls"]
    end = max(row["publishedAt"] for row in polls)
    cohort = pick(polls, date.fromisoformat(end))
    rows = list(rows_for(cohort))
    six = [row for row in rows if row["documentId"] != 14487]
    if args.csv:
        with args.csv.open("w", newline="", encoding="utf-8") as file:
            csv = DictWriter(file, fieldnames=list(rows[0]), lineterminator="\n")
            csv.writeheader()
            csv.writerows(rows)
    if args.history_csv:
        history = read(args.capture, "national-polls-history.json")["polls"]
        historical_records = []
        for poll in history:
            composition = poll.get("coalitionComposition")
            result = totals(list(rows_for([poll]))) if composition else {}
            historical_records.append({
                "documentId": poll["documentId"], "pollster": poll["pollster"],
                "publishedAt": poll["publishedAt"], "questionType": poll["questionType"],
                "source": composition["source"] if composition else poll.get("publicationUrl", ""),
                **{name: result.get(name, "") for name in ("sample", "centreLeft", "centreRight", "unassigned")},
                "status": "Parzialmente verificato" if composition else "In revisione",
            })
        with args.history_csv.open("w", newline="", encoding="utf-8") as file:
            csv = DictWriter(file, fieldnames=list(historical_records[0]), lineterminator="\n")
            csv.writeheader()
            csv.writerows(historical_records)
    print(json.dumps({
        "date": end, "cohort": [row["documentId"] for row in cohort],
        "byPoll": {str(poll["documentId"]): totals([row for row in rows if row["documentId"] == poll["documentId"]]) for poll in cohort},
        "all": totals(rows),
        "without14487": totals(six) if len(six) < len(rows) else None,
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
