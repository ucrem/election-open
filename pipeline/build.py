"""Validate a synthetic poll file and publish a reproducible snapshot."""

import argparse
from datetime import date, timedelta
import hashlib
import json
import math
import os
from pathlib import Path
import re
import sys
from tempfile import NamedTemporaryFile

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
DEMO_INPUT = ROOT / "data/demo/it-national.json"
DEMO_OUTPUT = ROOT / "public/data/v1/it/national-demo.json"
WINDOW_DAYS = 21
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")


def parse_date(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError(f"Expected an ISO calendar date, got {value!r}")
    return date.fromisoformat(value)


def is_slug(value):
    return isinstance(value, str) and SLUG.fullmatch(value) is not None


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"Duplicate JSON key: {key}")
        result[key] = value
    return result


def validate(raw):
    header = {"schemaVersion", "kind", "country", "contest", "lists", "polls"}
    if not isinstance(raw, dict) or set(raw) != header:
        raise ValueError("Invalid dataset fields")
    if type(raw["schemaVersion"]) is not int or raw["schemaVersion"] != 1 or raw["kind"] != "synthetic":
        raise ValueError("This pipeline only accepts version 1 synthetic data")
    if not isinstance(raw["country"], str) or not re.fullmatch(r"[A-Z]{2}", raw["country"]):
        raise ValueError("Expected a two-letter uppercase country code")
    if not is_slug(raw["contest"]):
        raise ValueError("Invalid contest identifier")
    lists = raw["lists"]
    if not isinstance(lists, list) or not lists or not all(map(is_slug, lists)) or len(set(lists)) != len(lists):
        raise ValueError("Expected a non-empty list of unique list identifiers")
    if not isinstance(raw["polls"], list) or not raw["polls"]:
        raise ValueError("Expected at least one poll")
    ids = set()
    poll_fields = {"id", "source", "fieldworkEnd", "publishedAt", "sampleSize", "shares"}
    for poll in raw["polls"]:
        if not isinstance(poll, dict) or set(poll) != poll_fields:
            raise ValueError("Invalid poll fields")
        poll_id = poll["id"]
        if not is_slug(poll_id) or poll_id in ids or not is_slug(poll["source"]):
            raise ValueError(f"Invalid or duplicate poll identifier: {poll_id!r}")
        ids.add(poll_id)
        if parse_date(poll["fieldworkEnd"]) > parse_date(poll["publishedAt"]):
            raise ValueError(f"Fieldwork ends after publication in {poll_id}")
        if type(poll["sampleSize"]) is not int or not 1 <= poll["sampleSize"] <= 1_000_000_000:
            raise ValueError(f"Invalid sample size in {poll_id}")
        shares = poll["shares"]
        if (
            not isinstance(shares, list)
            or len(shares) != len(lists)
            or any(type(share) not in (int, float) or not 0 <= share <= 100 for share in shares)
            or not math.isclose(sum(shares), 100.0, abs_tol=0.01, rel_tol=0)
        ):
            raise ValueError(f"Vote shares must match the lists and total 100% in {poll_id}")


def snapshot(source):
    raw = json.loads(source, object_pairs_hook=unique_object)
    validate(raw)
    polls = sorted(raw["polls"], key=lambda poll: (poll["publishedAt"], poll["id"]))
    dates = sorted({poll["publishedAt"] for poll in polls})
    series = []
    for published_at in dates:
        as_of = parse_date(published_at)
        first_date = as_of - timedelta(days=WINDOW_DAYS - 1)
        active = [
            poll for poll in polls
            if first_date <= parse_date(poll["fieldworkEnd"]) <= as_of
            and poll["publishedAt"] <= published_at
        ]
        if not active:
            continue
        shares = np.average(
            [poll["shares"] for poll in active],
            axis=0,
            weights=[poll["sampleSize"] for poll in active],
        )
        series.append({
            "date": published_at,
            "pollCount": len(active),
            "shares": np.round(shares, 4).tolist(),
        })
    if not series:
        raise ValueError("No poll is eligible for the aggregation window")
    return {
        **raw,
        "polls": polls,
        "inputSha256": hashlib.sha256(source).hexdigest(),
        "method": {"id": "sample-weighted-rolling", "version": 1, "windowDays": WINDOW_DAYS},
        "series": series,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=DEMO_INPUT)
    parser.add_argument("--output", type=Path, default=DEMO_OUTPUT)
    parser.add_argument("--check", action="store_true", help="Verify without modifying the snapshot")
    args = parser.parse_args()
    try:
        result = snapshot(args.input.read_bytes())
        payload = (json.dumps(result, indent=2, ensure_ascii=False, allow_nan=False) + "\n").encode()
        if args.check:
            if args.output.read_bytes() != payload:
                raise ValueError(f"{args.output} is stale; run python -m pipeline.build")
        else:
            args.output.parent.mkdir(parents=True, exist_ok=True)
            with NamedTemporaryFile(dir=args.output.parent, delete=False) as handle:
                temporary = Path(handle.name)
                try:
                    handle.write(payload)
                    handle.close()
                    os.replace(temporary, args.output)
                finally:
                    temporary.unlink(missing_ok=True)
    except (OSError, ValueError) as error:
        print(error, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
