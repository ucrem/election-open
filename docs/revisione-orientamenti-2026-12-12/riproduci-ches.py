"""Reproduce the Italian 2024 CHES means from original expert responses."""

import argparse
import csv
import hashlib
import json
from collections import defaultdict
from pathlib import Path
from statistics import mean, median
from urllib.request import urlopen

DOCS = Path(__file__).resolve().parent
AXES = ("lrgen", "lrecon", "galtan")
ITALIAN_UNITS = {811, 815, 827, 832, 837, 838, 844, 845, 849, 850}


def checked_files(directory, download):
    manifest = json.loads((DOCS / "fonti-ches.json").read_text(encoding="utf-8"))
    directory.mkdir(parents=True, exist_ok=True)
    for name, metadata in manifest.items():
        path = directory / name
        if not path.exists() and download:
            with urlopen(metadata["url"], timeout=45) as response:
                payload = response.read()
            if hashlib.sha256(payload).hexdigest() != metadata["sha256"]:
                raise ValueError(f"SHA-256 mismatch for {name}")
            path.write_bytes(payload)
        if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest() != metadata["sha256"]:
            raise ValueError(f"Missing file or SHA-256 mismatch for {path}")


def csv_rows(file):
    with file.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def reproduce(directory):
    experts = defaultdict(list)
    for row in csv_rows(directory / "ches-2024-experts.csv"):
        if row["cname"] == "Italy":
            experts[int(row["party_id"])].append(row)
    published = {
        int(row["party_id"]): row for row in csv_rows(directory / "ches-2024.csv")
        if row["country"] == "8"
    }
    if experts.keys() != published.keys() or experts.keys() != ITALIAN_UNITS:
        raise ValueError("Unexpected coverage for the Italian 2024 wave")
    units = []
    for party_id, rows in sorted(experts.items()):
        observed = published[party_id]
        if len(rows) != 15 or len({row["id"] for row in rows}) != 15:
            raise ValueError(f"Unexpected expert respondents for unit {party_id}")
        axes = {}
        for axis in AXES:
            values = [float(row[axis]) for row in rows if row[axis].strip() not in ("", "NA")]
            raw_mean, published_mean = mean(values), float(observed[axis])
            if not all(0 <= value <= 10 for value in values) or abs(raw_mean - published_mean) >= 1e-6:
                raise ValueError(f"CHES mean mismatch for unit {party_id} on {axis}")
            axes[axis] = dict(mean=raw_mean, publishedMean=published_mean, n=len(values),
                              median=median(values), min=min(values), max=max(values))
        units.append(dict(unit=party_id, responseLabel=rows[0]["party"],
                          meansLabel=observed["party"], familyCode=int(observed["family"]),
                          identification="ambiguous (A in CSV files, A–IV in both codebooks)"
                          if party_id == 849 else "matched", **axes))
    return dict(observationWave=2024, validUnitCount=len(units), units=units)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="directory with the five pinned assets")
    parser.add_argument("--download", action="store_true", help="retrieves missing original assets")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    checked_files(args.input, args.download)
    content = json.dumps(reproduce(args.input), ensure_ascii=False, indent=2) + "\n"
    if args.output:
        args.output.write_text(content, encoding="utf-8")
    else:
        print(content)


if __name__ == "__main__":
    main()
