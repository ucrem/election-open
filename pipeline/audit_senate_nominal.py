"""Reconcile listed Senate final roll-call names with the published RDF votes."""

import argparse
from collections import Counter, defaultdict
import csv
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import unicodedata

from pipeline.program_parliamentary_votes import OUTPUT

ENDPOINT = "https://dati.senato.it/sparql"
NAME = "http://www.w3.org/2000/01/rdf-schema#label"
OSR = "http://dati.senato.it/osr/"
OPTIONS = {
    OSR + "favorevole": "for",
    OSR + "contrario": "against",
    OSR + "astenuto": "abstained",
}
AFFILIATIONS_QUERY = (
    "PREFIX osr: <http://dati.senato.it/osr/> SELECT DISTINCT ?s ?group ?start ?end "
    "WHERE { ?s <http://dati.camera.it/ocd/aderisce> ?aff. ?aff osr:legislatura 19; "
    "osr:gruppo ?group; osr:inizio ?start. OPTIONAL{?aff osr:fine ?end} }"
)
GROUP_NAMES_QUERY = (
    "PREFIX osr: <http://dati.senato.it/osr/> SELECT DISTINCT ?group ?label ?short ?start ?end "
    "WHERE { ?aff osr:legislatura 19; osr:gruppo ?group. ?group osr:denominazione ?d. "
    "?d osr:titolo ?label; osr:titoloBreve ?short; osr:inizio ?start. OPTIONAL{?d osr:fine ?end} }"
)
VOTE_URI = re.compile(r"http://dati\.senato\.it/votazione/19-\d+-\d+")
ROOT = Path(__file__).resolve().parents[1]


def vote_rows():
    coverage = ROOT / "docs/audit-parliamentary/events.csv"
    with coverage.open(encoding="utf-8", newline="") as stream:
        rows = list(csv.DictReader(stream))
    for row in rows:
        if row["chamber"] != "senate" or row["stage"] != "final":
            continue
        uri = row["primarySource"].replace("https://", "http://").removesuffix(".html")
        if VOTE_URI.fullmatch(uri):
            yield row, uri


def fetch_bindings(query, destination, download):
    if not destination.exists() and download:
        subprocess.run(
            ["curl", "--max-time", "35", "--silent", "--show-error", "--fail", "--get",
             "--data-urlencode", "format=application/sparql-results+json",
             "--data-urlencode", f"query={query}", "--output", str(destination), ENDPOINT],
            check=True,
        )
    data = destination.read_bytes()
    rows = json.loads(data)["results"]["bindings"]
    return [{key: value["value"] for key, value in row.items()} for row in rows], sha256(data).hexdigest()


def fetch_votes(votes, cache, download):
    results = defaultdict(lambda: defaultdict(set))
    digests = {}
    uris = sorted({uri for _, uri in votes})
    for offset in range(0, len(uris), 16):
        batch = uris[offset:offset + 16]
        identifiers = " || ".join(f"?v = <{uri}>" for uri in batch)
        positions = " || ".join(f"?option = <{position}>" for position in OPTIONS)
        query = (
            f"SELECT DISTINCT ?v ?option ?senator ?name WHERE {{ ?v ?option ?senator . "
            f"?senator <{NAME}> ?name . FILTER({identifiers}) FILTER({positions}) }}"
        )
        destination = cache / f"nominal-{offset // 16:02d}.json"
        rows, digests[destination.name] = fetch_bindings(query, destination, download)
        for binding in rows:
            uri, option, person, name = (binding[key] for key in ("v", "option", "senator", "name"))
            if uri not in batch:
                raise ValueError(f"{destination}: unexpected vote URI {uri}")
            results[uri][OPTIONS[option]].add((person, name))
    return results, digests


def name_key(name):
    # Sorting words reconciles surname-first listings without guessing aliases.
    normalized = unicodedata.normalize("NFKC", name).casefold().replace("’", "'")
    return " ".join(sorted(normalized.split()))


def indexed(rows, key):
    result = defaultdict(list)
    for row in rows:
        result[row[key]].append(row)
    return result


def active_on(row, date):
    return row["start"][:10] <= date <= row.get("end", "9999-12-31")[:10]


def group_results(source, date, affiliations, group_names):
    groups = defaultdict(Counter)
    missing = 0
    for option, voters in source.items():
        for person in {uri for uri, _ in voters}:
            membership = {row["group"] for row in affiliations[person] if active_on(row, date)}
            group_codes = {name["short"] for group in membership for name in group_names[group] if active_on(name, date)}
            if len(membership) != 1 or len(group_codes) != 1:
                missing += 1
            else:
                groups[next(iter(group_codes))][option] += 1
    return dict(groups), missing


def compare(votes, records, people, official, affiliations, group_names):
    for row, uri in votes:
        local = [event for event in records[row["lawId"]] if event["chamber"] == "senate"
                 and event["stage"] == "final" and event["act"] == row["act"] and event["date"] == row["voteDate"]]
        if len(local) != 1:
            raise ValueError(f"No unique vote for {row['lawId']}, {row['act']}")
        source = official[uri]
        expected = local[0]["totals"]
        details = local[0].get("individualVotes", {})
        expected_positions = ("for", "against", "abstained")
        totals_agree = all(
            len({person for person, _ in source[position]}) == expected[position]
            for position in expected_positions
        )
        local_names = {
            position: Counter(name_key(people[index]) for index in details.get(position, []))
            for position in expected_positions
        }
        source_names = {
            position: Counter(name_key(name) for _, name in source[position])
            for position in expected_positions
        }
        missing = sum(sum((source_names[position] - local_names[position]).values()) for position in expected_positions)
        additional = sum(sum((local_names[position] - source_names[position]).values()) for position in expected_positions)
        if not totals_agree:
            outcome = "fonte nominale incompleta o non conciliata"
        elif missing == additional == 0:
            outcome = "nominativi e opzioni coincidenti"
        elif not details:
            outcome = "nominativi ufficiali presenti, assenti in catalogo"
        else:
            outcome = "differenze nominali da verificare"
        groups, unresolved = group_results(source, row["voteDate"], affiliations, group_names)
        group_table = local[0].get("groups")
        catalog_groups = {
            entry["name"]: Counter({key: entry[key] for key in expected_positions if entry[key]})
            for entry in group_table or []
        }
        catalog_groups = {name: counts for name, counts in catalog_groups.items() if counts}
        if not totals_agree or unresolved:
            group_outcome = "attribuzione di gruppo incompleta"
        elif not group_table:
            group_outcome = "gruppi ufficiali ricostruibili, assenti in catalogo"
        elif catalog_groups == groups:
            group_outcome = "distribuzione per gruppo esatta"
        else:
            group_outcome = "distribuzione o denominazione di gruppo da correggere"
        yield {
            "lawId": row["lawId"], "act": row["act"], "date": row["voteDate"],
            "source": row["primarySource"], "nominalTotalsAgree": totals_agree,
            "officialFor": len(source["for"]), "officialAgainst": len(source["against"]),
            "officialAbstained": len(source["abstained"]), "unmatchedOfficial": missing,
            "unmatchedCatalog": additional, "outcome": outcome,
            "officialGroupCount": len(groups), "unresolvedGroupVotes": unresolved,
            "groupOutcome": group_outcome,
        }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--group-confirmations", type=Path)
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    args.output.mkdir(parents=True, exist_ok=True)
    votes = list(vote_rows())
    snapshot = json.loads(OUTPUT.read_bytes())
    official, digests = fetch_votes(votes, args.cache, args.download)
    memberships, digests["affiliations.json"] = fetch_bindings(
        AFFILIATIONS_QUERY, args.cache / "affiliations.json", args.download,
    )
    names, digests["group-names.json"] = fetch_bindings(
        GROUP_NAMES_QUERY, args.cache / "group-names.json", args.download,
    )
    affiliations, group_names = indexed(memberships, "s"), indexed(names, "group")
    rows = list(compare(votes, snapshot["records"], snapshot["people"], official,
                        affiliations, group_names))
    if args.group_confirmations:
        captures = []
        for expected, (_, uri) in zip(rows, votes, strict=True):
            if not expected["nominalTotalsAgree"] or expected["unresolvedGroupVotes"]:
                raise ValueError(f"Group attribution failed for {uri}")
            groups, _ = group_results(official[uri], expected["date"], affiliations, group_names)
            captures.append({
                **{key: expected[key] for key in ("lawId", "act", "date", "source")},
                "groups": [{"name": name, **{option: counts[option] for option in OPTIONS.values()}}
                           for name, counts in sorted(groups.items())],
            })
        encoded = ",\n".join("  " + json.dumps(row, ensure_ascii=False) for row in captures)
        args.group_confirmations.write_text("[\n" + encoded + "\n]\n", encoding="utf-8", newline="\n")
    with (args.output / "senate-nominal.csv").open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=rows[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    counts = dict(Counter(row["outcome"] for row in rows))
    group_counts = dict(Counter(row["groupOutcome"] for row in rows))
    summary = {"electronicFinalsChecked": len(rows), "results": counts,
               "groupResults": group_counts, "responseDigests": digests}
    print(summary)
    (args.output / "senate-nominal.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
