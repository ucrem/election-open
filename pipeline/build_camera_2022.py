"""Aggregate the Eligendo 2022 Chamber list votes on the 2026 Istat map."""

import argparse
from collections import Counter, defaultdict
import csv
from hashlib import sha256
from io import BytesIO, StringIO
import json
from pathlib import Path
import re
import unicodedata
from zipfile import ZipFile

import shapefile

from pipeline.build import ROOT

DATA = ROOT / "public/data/v1/it"
OUTPUT = DATA / "camera-2022-territorial.json"
ELECTION_SOURCE = "https://dait.interno.gov.it/documenti/opendata/catalogoagid/camera-2022-Italia-livcomune.csv"
ELECTION_CATALOG = "https://www.dati.gov.it/node/view-dataset/dataset?id=caca3eec-122a-4668-a75b-3a2426ce3ae6"
MUNICIPALITIES = "Com01012026_g/Com01012026_g_WGS84.dbf"
ISTAT_CHANGES = "https://www.istat.it/wp-content/uploads/2024/09/Novita-2026-2017.pdf"


# Earlier municipalities stay with their successors' province on the 2026 map.
PREVIOUS_NAMES = {
    1: {
        "Calliano": "Calliano Monferrato",
        "Grana": "Grana Monferrato",
        "Montemagno": "Montemagno Monferrato",
        "Murisengo": "Murisengo Monferrato",
        "Moransengo": "Moransengo-Tonengo",
        "Tonengo": "Moransengo-Tonengo",
    },
    3: {
        "Bardello": "Bardello con Malgesso e Bregano",
        "Bregano": "Bardello con Malgesso e Bregano",
        "Malgesso": "Bardello con Malgesso e Bregano",
        "Ronago": "Uggiate con Ronago",
        "Uggiate-Trevano": "Uggiate con Ronago",
        "Albaredo Arnaboldi": "Campospinoso Albaredo",
        "Campospinoso": "Campospinoso Albaredo",
    },
    4: {"Montagna/Montan": "Montagna sulla Strada del Vino"},
    5: {
        "Alano di Piave": "Setteville",
        "Quero Vas": "Setteville",
        "Carceri": "Santa Caterina d'Este",
        "Vighizzolo d'Este": "Santa Caterina d'Este",
        "Gambugliano": "Sovizzo",
    },
    13: {"Popoli": "Popoli Terme"},
    18: {"Ionadi": "Jonadi"},
    19: {"Tripi": "Tripi - Abakainon"},
}


def normalize(name):
    return re.sub(r"[^A-Z0-9]", "", unicodedata.normalize("NFKD", name.upper()))


def decode_istat_name(value):
    raw = value.encode("latin-1")
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        return raw.decode("cp1252")


def read_municipalities(payload, province_regions):
    municipalities = defaultdict(set)
    codes = defaultdict(set)
    with ZipFile(BytesIO(payload)) as archive:
        dbf = BytesIO(archive.read(MUNICIPALITIES))
        with shapefile.Reader(dbf=dbf, encoding="latin-1") as layer:
            for record in layer.iterRecords():
                region = record["COD_REG"]
                province = record["COD_UTS"]
                code = record["PRO_COM_T"]
                if province_regions.get(province) != region:
                    raise ValueError(f"Istat municipality {code} does not match the map")
                codes[region].add(code)
                name = decode_istat_name(record["COMUNE"])
                other_name = decode_istat_name(record["COMUNE_A"])
                local_name = name.removesuffix(other_name).rstrip("-/ ") if other_name else name
                for alias in {name, local_name, other_name} - {""}:
                    municipalities[region, normalize(alias)].add((code, province))

    for region, aliases in PREVIOUS_NAMES.items():
        for previous, current in aliases.items():
            municipalities[region, normalize(previous)].update(
                municipalities[region, normalize(current)]
            )
    return municipalities, codes


def summarize(votes_by_area):
    areas = {}
    for area, votes in sorted(votes_by_area.items()):
        best = max(votes.values())
        areas[area] = {
            "leadingLists": sorted(name for name, count in votes.items() if count == best),
            "leadingVotes": best,
            "totalListVotes": votes.total(),
        }
    return areas


def import_votes(election, municipalities, geography):
    if sha256(municipalities).hexdigest() != geography["inputSha256"]:
        raise ValueError("The Istat archive must match the one used to build the map")
    province_regions = {item["id"]: item["regionId"] for item in geography["provinces"]}
    regions = {normalize(item["name"]): item["id"] for item in geography["regions"]}
    regions["TRENTINOALTOADIGESUDTIROL"] = 4
    names, expected_codes = read_municipalities(municipalities, province_regions)
    totals = {"regions": defaultdict(Counter), "provinces": defaultdict(Counter)}
    municipal_votes = defaultdict(Counter)
    seen = set()
    covered_codes = defaultdict(set)
    for row in csv.DictReader(StringIO(election.decode("utf-8-sig")), delimiter=";"):
        if row["DATAELEZIONE"].split()[0] != "25/9/2022" or row["CODTIPOELEZIONE"] != "C":
            raise ValueError("Unexpected election or chamber")
        constituency = row["CIRC-REG"]
        region = regions[normalize(re.sub(r" [1-4]$", "", constituency))]
        municipality = row["COMUNE"]
        matches = names[region, normalize(municipality)]
        if len(matches) != 1:
            raise ValueError(f"Unmatched or ambiguous municipality: {region}, {municipality}")
        code, province = next(iter(matches))
        covered_codes[region].add(code)
        name = row["DESCRLISTA"].strip()
        votes = int(row["VOTILISTA"])
        key = (constituency, row["COLLUNINOM"], municipality, name)
        if key in seen or not name or votes < 0:
            raise ValueError(f"Duplicate or invalid vote row: {key}")
        seen.add(key)
        totals["regions"][region][name] += votes
        totals["provinces"][province][name] += votes
        municipal_votes[int(code)][name] += votes

    # Valle d'Aosta was contested in a single-member race and is outside this list file.
    expected_coverage = {region: codes for region, codes in expected_codes.items() if region != 2}
    if covered_codes != expected_coverage:
        raise ValueError("The municipal vote file does not cover the expected territory")
    return totals, municipal_votes


def build(election, municipalities, geography):
    totals, _ = import_votes(election, municipalities, geography)
    return {
        "schemaVersion": 1,
        "country": "IT",
        "chamber": "camera",
        "electionDate": "2022-09-25",
        "boundariesAsOf": geography["asOf"],
        "publisher": "Ministero dell'Interno – DAIT / Eligendo",
        "license": "https://creativecommons.org/licenses/by/4.0/",
        "source": ELECTION_SOURCE,
        "catalog": ELECTION_CATALOG,
        "sourceSha256": sha256(election).hexdigest(),
        "istatArchive": geography["source"],
        "istatArchiveSha256": geography["inputSha256"],
        "istatChanges": ISTAT_CHANGES,
        **{level: summarize(areas) for level, areas in totals.items()},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("election_csv", type=Path)
    parser.add_argument("istat_archive", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    geography = json.loads((DATA / "boundaries-2026.json").read_bytes())
    snapshot = build(args.election_csv.read_bytes(), args.istat_archive.read_bytes(), geography)
    content = (json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    if args.check:
        if OUTPUT.read_bytes() != content:
            parser.exit(1, f"{OUTPUT} differs from the generated results\n")
    else:
        OUTPUT.write_bytes(content)


if __name__ == "__main__":
    main()
