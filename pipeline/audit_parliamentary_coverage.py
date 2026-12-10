"""Reconcile recorded Italian final votes against the two official archives."""

import argparse
from collections import Counter
import csv
from hashlib import sha256
import json
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from pipeline.program_parliamentary_votes import CONFIRMED, INDEX, OUTPUT, SENATE_GROUPS, camera_final_votes

DETAIL_CONFIRMATIONS = {
    # The index abbreviates the bill. The detail page and the session record include the suffix.
    "739_14": ("A.C. 3106", "A.C. 3106-A"),
}
SENATE_VOICE_VOTE = (
    "https://www.senato.it/node/94168/printable/print?did=60613&tab=trattazioni_aula"
)


def camera_reference(url):
    query = {key.lower(): values for key, values in parse_qs(urlsplit(url).query).items()}
    return query.get("rifvotazione", [None])[0]


def matches(source, expected, reference):
    if any(source[key] != expected[key] for key in ("date", "totals", "summary")):
        return False
    return source["act"] == expected["act"] or DETAIL_CONFIRMATIONS.get(reference) == (
        source["act"], expected["act"],
    )


def write_csv(path, rows):
    with path.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def senate_index(content):
    indexed = {}
    for row in json.loads(content)["results"]["bindings"]:
        act, date, uri = (row[key]["value"] for key in ("n", "d", "v"))
        totals = tuple(int(row[key]["value"]) for key in ("f", "c", "a"))
        key = (act, date, totals)
        indexed.setdefault(key, set()).add(uri)
    if not indexed:
        raise ValueError("No official Senate finals available for comparison")
    return indexed


def main(cache, out, senate_file):
    index = json.loads(INDEX.read_bytes())
    snapshot = json.loads(OUTPUT.read_bytes())
    reviewed = json.loads(CONFIRMED.read_bytes())
    senate_content = senate_file.read_bytes()
    senate = senate_index(senate_content)
    confidence_sources = {
        event["eventId"]: event["source"]
        for events in reviewed.values()
        for event in events
        if event["chamber"] == "chamber" and event["stage"] == "confidence" and "names" in event
    }
    official_senate_sources = {row["source"] for row in json.loads(SENATE_GROUPS.read_bytes())}
    laws = index["laws"]
    years = sorted({law["date"][:4] for law in laws})
    cache.mkdir(parents=True, exist_ok=True)
    out.mkdir(parents=True, exist_ok=True)
    official = {
        year: camera_final_votes(year, cache)
        for year in years
    }
    sources = {}
    for year in years:
        for _, _, vote in official[year]:
            reference = camera_reference(vote["source"])
            if reference is None or reference in sources:
                raise ValueError(f"Bad or repeated identifier in Camera {year}: {reference}")
            sources[reference] = vote
    event_rows, coverage = [], []
    types = ("final", "reading", "committee", "confidence", "showOfHands")
    for law in laws:
        law_id = str(law["id"])
        events = snapshot["records"].get(law_id, [])
        counts = Counter((event["chamber"], event["stage"]) for event in events)
        coverage.append({
            "lawId": law_id, "lawDate": law["date"], "lawNumber": law["number"],
            **{
                f"{chamber}_{stage}": counts[(chamber, stage)]
                for chamber in ("chamber", "senate") for stage in types
            },
        })
        for row in events:
            chamber = row["chamber"]
            stage = row["stage"]
            reference = camera_reference(row["source"]) if chamber == "chamber" else None
            compared = chamber == "chamber" and stage == "final"
            official_event = sources.get(reference) if compared else None
            confirmed = official_event and matches(official_event, row, reference)
            primary_source = official_event["source"] if confirmed else ""
            confidence_confirmed = confidence_sources.get(row.get("eventId")) == row["source"]
            confirmed = confirmed or confidence_confirmed
            senate_electronic = chamber == "senate" and stage == "final" and "totals" in row
            senate_sources = senate.get((
                row["act"].removeprefix("A.S. "),
                row["date"],
                tuple(row.get("totals", {}).get(key) for key in ("for", "against", "abstained")),
            ), set()) if senate_electronic else set()
            senate_electronic_confirmed = len(senate_sources) == 1
            senate_voice_confirmed = (
                chamber == "senate" and stage == "final"
                and (law_id, row["act"], row["date"]) == ("1920260221", "A.S. 2098", "2026-11-25")
                and "totals" not in row
            )
            senate_reading_confirmed = (
                chamber == "senate" and stage == "reading"
                and row["source"].replace("https://", "http://").removesuffix(".html") in senate.get((
                    row["act"].removeprefix("A.S. "), row["date"],
                    tuple(row.get("totals", {}).get(key) for key in ("for", "against", "abstained")),
                ), set())
            )
            senate_confidence_confirmed = (
                chamber == "senate" and stage == "confidence" and row["source"] in official_senate_sources
            )
            confirmed = confirmed or senate_electronic_confirmed or senate_voice_confirmed or senate_reading_confirmed or senate_confidence_confirmed
            status = "Parzialmente verificato" if confirmed else "In revisione"
            finding = "Data, suffisso dell'atto e totali riscontrati nell'archivio Camera."
            if confidence_confirmed:
                primary_source = row["source"]
                finding = "Articolo, seduta, totali e nominativi riscontrati nel resoconto stenografico Camera."
            elif senate_electronic_confirmed:
                primary_source = next(iter(senate_sources)).replace("http://", "https://") + ".html"
                finding = "Atto, data e totali riscontrati nell'archivio elettronico Senato."
            elif senate_confidence_confirmed or senate_reading_confirmed:
                primary_source = row["source"]
                status = "Verificato e corretto"
                finding = "Voto riconciliato con i nominativi elettronici e le affiliazioni ufficiali alla data."
            elif senate_voice_confirmed:
                primary_source = SENATE_VOICE_VOTE
                finding = "Iter della seduta 480: approvazione per alzata di mano, senza totali."
            elif senate_electronic:
                finding = "Nessuna corrispondenza univoca per atto, data e totali nell'archivio elettronico Senato."
            elif reference in DETAIL_CONFIRMATIONS and confirmed:
                finding = "Il dettaglio Camera 739/14 documenta il suffisso -A assente dall'indice."
            elif compared and not confirmed:
                finding = "Scarto o identificativo non trovato nell'indice acquisito."
            elif not compared:
                finding = "Presenza nel dataset. Riscontro ufficiale sistematico ancora aperto."
            roll_call = row.get("individualVotes")
            nominal_coverage = "absent"
            if roll_call is not None:
                expected = row.get("totals", {})
                differences = [
                    amount - len(roll_call.get(key, ())) for key, amount in expected.items()
                ]
                if not expected:
                    nominal_coverage = "totals unavailable"
                elif min(differences) < 0:
                    nominal_coverage = "inconsistent"
                else:
                    nominal_coverage = "partial" if any(differences) else "complete"
            event_rows.append({
                "lawId": law_id, "chamber": chamber, "stage": stage, "act": row["act"],
                "voteDate": row["date"], "voteId": reference or row.get("eventId", ""),
                "article": row.get("article", ""), "recordedSource": row["source"],
                "primarySource": primary_source,
                "for": row.get("totals", {}).get("for", ""), "against": row.get("totals", {}).get("against", ""),
                "abstained": row.get("totals", {}).get("abstained", ""),
                "scrutiny": row.get("scrutiny", ""), "reading": row.get("reading", ""),
                "nominalCoverage": nominal_coverage,
                "primaryComparison": bool(confirmed), "auditStatus": status, "finding": finding,
            })
    write_csv(out / "coverage-by-law.csv", coverage)
    write_csv(out / "events.csv", event_rows)
    manifest = {
        "officialChamberIndex": {
            year: {"sha256": sha256((cache / f"camera-{year}.html").read_bytes()).hexdigest(),
                   "approvedVotesParsed": len(official[year])}
            for year in years
        },
        "catalogLaws": len(coverage),
        "events": len(event_rows),
        "officialSenateIndex": {
            "sha256": sha256(senate_content).hexdigest(),
            "votes": len(set.union(*senate.values())),
        },
        "chamberFinalWithPrimaryCrosscheck": sum(
            row["chamber"] == "chamber" and row["stage"] == "final" and row["primaryComparison"]
            for row in event_rows
        ),
        "chamberConfidenceWithPrimaryCrosscheck": sum(
            row["stage"] == "confidence" and row["chamber"] == "chamber" and row["primaryComparison"] for row in event_rows
        ),
        "chamberFinalsWithDiscrepancy": [
            {"lawId": row["lawId"], "voteId": row["voteId"], "act": row["act"]}
            for row in event_rows
            if row["chamber"] == "chamber" and row["stage"] == "final" and not row["primaryComparison"]
        ],
        "senateNonFinalWithPrimaryCrosscheck": sum(
            row["chamber"] == "senate" and row["stage"] in {"reading", "confidence"} and row["primaryComparison"]
            for row in event_rows
        ),
        "senateFinalWithPrimaryCrosscheck": sum(
            row["chamber"] == "senate" and row["stage"] == "final" and row["primaryComparison"]
            for row in event_rows
        ),
        "senateFinalsWithDiscrepancy": [
            {"lawId": row["lawId"], "act": row["act"]}
            for row in event_rows
            if row["chamber"] == "senate" and row["stage"] == "final" and not row["primaryComparison"]
        ],
        "nominalCoverage": dict(Counter(row["nominalCoverage"] for row in event_rows)),
    }
    print(json.dumps(manifest, indent=2))
    (out / "comparison.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--senate-file", type=Path, required=True)
    args = parser.parse_args()
    main(args.cache, args.output, args.senate_file)
