"""Fit the latest national polling snapshot to 2022 municipal list votes."""

import argparse
from collections import Counter, defaultdict
from datetime import date, timedelta
import gzip
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

import numpy as np
import shapefile

from pipeline.build_boundaries import HEIGHT, PADDING, REGIONS, SOURCE as ISTAT_SOURCE, geometry, read_layer
from pipeline.build_camera_2022 import (
    DATA,
    ELECTION_CATALOG,
    ELECTION_SOURCE,
    ROOT,
    decode_istat_name,
    import_votes,
    normalize,
)
from pipeline.poll_identity import electoral_list_id, pollster_key

OUTPUT = DATA / "municipal-projection.json"
COMPRESSED = DATA / "municipal-projection.json.gz"
SUMMARY = DATA / "municipal-projection-summary.json"
BASELINE = DATA / "municipal-votes-2022.json"
MUNICIPALITIES = "Com01012026_g/Com01012026_g_WGS84"
PROJECTION_OPTIONS = json.loads((ROOT / "data/it/projection-groups.json").read_bytes())["centre-lists"]
HYBRID = json.loads((ROOT / "data/it/territorial-hybrid-model.json").read_bytes())
WINDOW_DAYS = 21
GEOMETRY_SCALE = 4
OTHER = "other"
NEW_PARTY = "it-ir-78"
ALLIANCE = "avs"
CENTRE = "centre-lists"
EUROPE = "it-ir-47"

# Only combine categories that can be reconstructed across the source ballots.
LIST_GROUPS_2022 = {
    "FRATELLI D'ITALIA CON GIORGIA MELONI": "it-ir-04",
    "PARTITO DEMOCRATICO - ITALIA DEMOCRATICA E PROGRESSISTA": "it-ir-29",
    "MOVIMENTO 5 STELLE": "it-ir-63",
    "FORZA ITALIA": "it-ir-20",
    "LEGA PER SALVINI PREMIER": "it-ir-41",
    "ALLEANZA VERDI E SINISTRA": ALLIANCE,
    "AZIONE - ITALIA VIVA - CALENDA": CENTRE,
    "+EUROPA": EUROPE,
}
GROUPS = (*LIST_GROUPS_2022.values(), NEW_PARTY, OTHER)


def poll_group(result, fieldwork_end=None):
    party = result.get("partyId")
    if party in GROUPS:
        return party
    label = normalize(result["label"])
    if electoral_list_id(label, fieldwork_end) == ALLIANCE:
        return ALLIANCE
    if party in {"it-ir-51", "it-ir-52"} or (
        "AZIONE" in label and "CENTRO" in label
    ) or "ITALIAVIVA" in label or any(
        label == normalize(entry["label"]) and fieldwork_end and fieldwork_end >= entry["validFrom"]
        for entry in PROJECTION_OPTIONS
    ):
        return CENTRE
    return OTHER


def national_targets(snapshot):
    polls = snapshot["polls"]
    as_of = max(poll["publishedAt"] for poll in polls)
    window_start = (date.fromisoformat(as_of) - timedelta(days=WINDOW_DAYS - 1)).isoformat()
    latest = {}
    for poll in sorted(polls, key=lambda p: (p["fieldworkEnd"], p["publishedAt"], p["documentId"])):
        if poll["fieldworkEnd"] < window_start:
            continue
        shares = Counter()
        for result in poll["results"]:
            shares[poll_group(result, poll["fieldworkEnd"])] += result["share"]
        if set(GROUPS) - shares.keys():
            continue
        latest[pollster_key(poll["pollster"])] = (poll, shares)
    if not latest:
        return None

    weighted = np.zeros(len(GROUPS))
    for poll, shares in latest.values():
        weighted += poll["sampleSize"] * np.array([shares[group] for group in GROUPS]) / shares.total()
    return as_of, sorted(poll["documentId"] for poll, _ in latest.values()), weighted / weighted.sum()


def fit_projection(seed, turnout, targets):
    """Keep local vote totals fixed and match vote-weighted national targets."""
    allocation = seed.copy()
    column_totals = targets * turnout.sum()
    for _ in range(500):
        allocation *= np.divide(
            column_totals, allocation.sum(axis=0),
            out=np.zeros_like(column_totals), where=column_totals > 0,
        )
        allocation *= (turnout / allocation.sum(axis=1))[:, None]
        if np.max(np.abs(allocation.sum(axis=0) - column_totals)) < 0.01:
            return allocation
    raise ValueError("The projection did not match the national targets")


def leading_result(votes):
    leading_votes = max(votes.values())
    leaders = sorted(name for name, count in votes.items() if count == leading_votes)
    return {
        "id": LIST_GROUPS_2022.get(leaders[0]) if len(leaders) == 1 else None,
        "name": " / ".join(leaders),
        "share": round(100 * leading_votes / votes.total(), 4),
    }


def projected_result(counts):
    total = counts.sum()
    index = int(counts.argmax())
    return {
        "id": GROUPS[index],
        "share": round(100 * float(counts[index] / total), 4),
        "shares": [round(100 * float(count / total), 4) for count in counts],
    }


def municipal_boundaries(archive_bytes):
    with ZipFile(BytesIO(archive_bytes)) as archive:
        with read_layer(archive, REGIONS) as regions:
            left, bottom, right, top = regions.bbox
        files = {
            suffix: BytesIO(archive.read(f"{MUNICIPALITIES}.{suffix}"))
            for suffix in ("shp", "shx", "dbf")
        }
        scale = (HEIGHT - 2 * PADDING) * GEOMETRY_SCALE / (top - bottom)
        width = round((right - left) * scale) + 2 * PADDING
        height = (HEIGHT - 2 * PADDING) * GEOMETRY_SCALE + 2 * PADDING
        with shapefile.Reader(**files, encoding="latin-1") as source:
            areas = []
            for entry in source.iterShapeRecords():
                x_min, y_min, x_max, y_max = entry.shape.bbox
                areas.append({
                    "id": entry.record["PRO_COM"],
                    "regionId": entry.record["COD_REG"],
                    "provinceId": entry.record["COD_UTS"],
                    "name": decode_istat_name(entry.record["COMUNE"]),
                    "path": geometry(entry.shape, left, top, scale),
                    "center": [
                        round(((x_min + x_max) / 2 - left) * scale) + PADDING,
                        round((top - (y_min + y_max) / 2) * scale) + PADDING,
                    ],
                })
    return width, height, sorted(areas, key=lambda area: area["id"])


def grouped_votes(votes):
    grouped = Counter()
    for name, count in votes.items():
        grouped[LIST_GROUPS_2022.get(name, OTHER)] += count
    grouped[NEW_PARTY] = (grouped["it-ir-04"] + grouped["it-ir-41"]) / 2
    return [grouped[group] for group in GROUPS]


def write_baseline(election, archive, geography, check=False):
    _, votes = import_votes(election, archive, geography)
    content = {
        "ballotsSha256": sha256(election).hexdigest(),
        "geographySha256": sha256(archive).hexdigest(),
        "groups": list(GROUPS),
        "areas": [
            [area["id"], area["provinceId"]]
            for area in municipal_boundaries(archive)[2] if area["id"] in votes
        ],
        "municipalities": {
            code: [rows.total(), *grouped_votes(rows)]
            for code, rows in sorted(votes.items())
        },
    }
    encoded = (json.dumps(content, separators=(",", ":")) + "\n").encode()
    if check:
        if BASELINE.read_bytes() != encoded:
            raise ValueError(f"{BASELINE} differs from the official municipal baseline")
    else:
        BASELINE.write_bytes(encoded)


def hybrid_seed(votes, turnout, targets):
    """Apply the fixed exploratory blend to actual vote counts before fitting."""
    unobserved = GROUPS.index(HYBRID["unobservedList"])
    actual = votes.copy()
    actual[:, unobserved] = 0
    if not np.allclose(actual.sum(axis=1), turnout, atol=1e-8, rtol=0):
        raise ValueError("The historical counts do not match the municipal totals")
    national = actual.sum(axis=0) / turnout.sum()
    swing = np.maximum(0, actual / turnout[:, None] + targets - national)
    swing /= swing.sum(axis=1, keepdims=True)
    return ((1 - HYBRID["nationalBlend"]) * swing + HYBRID["nationalBlend"] * targets) * turnout[:, None]


def build(election, archive, geography, snapshot, candidate=False):
    national = national_targets(snapshot)
    if national is None:
        return None
    as_of, polls, targets = national
    historical, municipal_votes = import_votes(election, archive, geography)
    width, height, areas = municipal_boundaries(archive)
    matched = [area for area in areas if area["id"] in municipal_votes]
    if len(matched) != len(municipal_votes):
        raise ValueError("The municipal geometries do not match the election import")

    seed = []
    turnout = []
    for area in matched:
        votes = municipal_votes[area["id"]]
        turnout.append(votes.total())
        seed.append(grouped_votes(votes))

    totals = np.array(turnout)
    historical_votes = np.array(seed)
    # The published IPF initializes historical zeros with one vote shared nationally.
    starting = hybrid_seed(historical_votes, totals, targets) if candidate else historical_votes + targets
    fitted = fit_projection(starting, totals, targets)
    projections = {"regions": defaultdict(lambda: np.zeros(len(GROUPS))),
                   "provinces": defaultdict(lambda: np.zeros(len(GROUPS)))}
    for area, counts in zip(matched, fitted, strict=True):
        area["projected"] = projected_result(counts)
        area["historical"] = leading_result(municipal_votes[area["id"]])
        projections["regions"][area["regionId"]] += counts
        projections["provinces"][area["provinceId"]] += counts

    return {
        "schemaVersion": 1,
        **({"modelVersion": HYBRID["version"]} if candidate else {}),
        "asOf": as_of,
        "baselineDate": "2022-09-25",
        "baselineCatalog": ELECTION_CATALOG,
        "ballotsSha256": sha256(election).hexdigest(),
        "geographySha256": sha256(archive).hexdigest(),
        "polls": polls,
        "groups": list(GROUPS),
        "targets": [round(100 * float(share), 4) for share in targets],
        "width": width,
        "height": height,
        "municipalityCount": len(areas),
        "projectedMunicipalityCount": len(matched),
        "municipalities": areas,
        **{
            level: {
                key: {"projected": projected_result(counts), "historical": leading_result(historical[level][key])}
                for key, counts in sorted(projections[level].items())
            }
            for level in projections
        },
    }


def write_compressed(content, check):
    if COMPRESSED.exists() and gzip.decompress(COMPRESSED.read_bytes()) == content:
        return
    if check:
        raise ValueError(f"{COMPRESSED} differs from the municipal JSON")
    COMPRESSED.write_bytes(gzip.compress(content, compresslevel=9, mtime=0))


def download_baseline(url, expected_digest):
    with urlopen(url, timeout=60) as response:
        content = response.read()
    if sha256(content).hexdigest() != expected_digest:
        raise ValueError(f"The baseline source changed at {url}")
    return content


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("election_csv", type=Path, nargs="?")
    parser.add_argument("istat_archive", type=Path, nargs="?")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--download", action="store_true", help="Download the pinned official baseline")
    mode.add_argument("--compress-only", action="store_true", help="Refresh the compressed static asset")
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--hybrid-preview-output", type=Path, help="Write the versioned candidate outside the public data directory")
    parser.add_argument("--baseline-only", action="store_true", help="Export the reusable municipal vote counts")
    args = parser.parse_args()
    destination = args.hybrid_preview_output
    if destination:
        if args.compress_only or args.baseline_only:
            parser.error("Choose either candidate output or the legacy export mode")
        destination = destination.resolve()
        if destination.is_relative_to(DATA.parent.parent.parent.resolve()):
            parser.error("The candidate output must be outside public/")
        destination.mkdir(parents=True, exist_ok=True)
    if args.compress_only:
        write_compressed(OUTPUT.read_bytes(), args.check)
        return
    if args.download and (args.election_csv or args.istat_archive):
        parser.error("--download cannot be used with local files")
    if not args.download and not (args.election_csv and args.istat_archive):
        parser.error("Provide both baseline files or use --download")

    snapshot = json.loads((DATA / "national-polls.json").read_bytes())
    if not args.baseline_only and national_targets(snapshot) is None:
        if destination:
            parser.exit(1, "The candidate requires a comparable national snapshot\n")
        print("No comparable national ballots in the current window; keeping the last projection")
        write_compressed(OUTPUT.read_bytes(), args.check)
        return

    if args.download:
        baseline = json.loads(SUMMARY.read_bytes())
        election = download_baseline(ELECTION_SOURCE, baseline["ballotsSha256"])
        archive = download_baseline(ISTAT_SOURCE, baseline["geographySha256"])
    else:
        election = args.election_csv.read_bytes()
        archive = args.istat_archive.read_bytes()
    geography = json.loads((DATA / "boundaries-2026.json").read_bytes())
    if args.baseline_only:
        write_baseline(election, archive, geography, args.check)
        return
    result = build(election, archive, geography, snapshot, candidate=destination is not None)
    municipalities = {key: result.pop(key) for key in ("width", "height", "municipalities")}
    for path, data in ((SUMMARY, result), (OUTPUT, municipalities)):
        if destination:
            path = destination / path.name
        content = (json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n").encode()
        if args.check:
            if path.read_bytes() != content:
                parser.exit(1, f"{path} differs from the generated projection\n")
        else:
            path.write_bytes(content)
    if destination:
        encoded = gzip.compress((destination / OUTPUT.name).read_bytes(), compresslevel=9, mtime=0)
        compressed_file = destination / COMPRESSED.name
        if args.check:
            if compressed_file.read_bytes() != encoded:
                parser.exit(1, f"{compressed_file} differs from the generated gzip asset\n")
        else:
            compressed_file.write_bytes(encoded)
        return
    write_compressed(OUTPUT.read_bytes(), args.check)


if __name__ == "__main__":
    main()
