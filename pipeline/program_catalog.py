"""Build and seed ElectionOpen's source-backed Italian program catalog."""

import argparse
import json
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

from pipeline.poll_database import rpc

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / "data/it/program-archive-index.json"
EDITORIAL = ROOT / "data/it/program-editorial.json"
PARTY_ACTIVITY = ROOT / "public/data/v1/it/party-activity.json"
SNAPSHOT = ROOT / "public/data/v1/it/programs.json"
ARCHIVE_SITE = "https://dait.interno.gov.it/elezioni/trasparenza/elezioni-politiche-2022"
ARCHIVE_BASE = "https://dait.interno.gov.it/documenti/trasparenza/POLITICHE_20220925"
ARCHIVE_URL = f"{ARCHIVE_BASE}/POLITICHE_20220925.json"
ARCHIVE_DATE = "2022-09-25"
# The ministry confirms this deposit in its index but denies access to the Word file.
ARCHIVE_INDEX_ONLY = {"it-2022-list-32"}
ARCHIVE_IDS = {
    7: ["it-ir-51", "it-ir-52"],
    9: ["it-ir-41"],
    22: ["it-ir-19"],
    30: ["it-ir-45"],
    43: ["it-ir-20"],
    48: ["it-ir-56", "it-ir-25"],
    65: ["it-ir-13", "it-ir-44"],
    68: ["it-ir-04"],
    74: ["it-ir-63"],
    75: ["it-ir-29"],
    92: ["it-ir-47"],
}


def json_bytes(data):
    return (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode()


def archive_index():
    request = Request(ARCHIVE_URL, headers={"User-Agent": "ElectionOpen program archive catalog"})
    with urlopen(request, timeout=16) as response:
        original = json.load(response)
    if original["metadata"]["dt_elez"] not in {"25 09 2022", "25/09/2022", ARCHIVE_DATE}:
        raise ValueError("Unexpected election in the official archive")
    rows = []
    for symbol in original["contrass"]:
        # The ministry index repeats the AVS programme under 65/A and 65/B.
        # Both PDF paths return 404, while the parent 65 record has the same file.
        if str(symbol["n_ord"]) == "65" and symbol["l_fasc"] in {"A", "B"}:
            continue
        files = [entry["f_doc"] for entry in symbol["e_file"] or []
                 if str(entry["tp_doc"]) == "2" and entry["f_doc"]]
        if not files:
            continue
        folder = "/".join(quote(str(part), safe="") for part in (symbol["n_ord"], symbol["l_fasc"]) if part)
        name = " ".join(symbol["partito"].split())
        rows.append({
            "id": "it-2022-list-" + folder.lower().replace("/", "-"),
            "actorName": name,
            "partyIds": ARCHIVE_IDS.get(int(symbol["n_ord"]), []),
            "files": [f"{ARCHIVE_BASE}/Documenti/{folder}/{quote(file, safe='')}" for file in files],
        })
    if not rows or len({row["id"] for row in rows}) != len(rows):
        raise ValueError("Official program archive is empty or contains duplicate symbols")
    return sorted(rows, key=lambda row: row["id"])


def catalog():
    data = json.loads(EDITORIAL.read_bytes())
    sources = data["sources"]

    def evidence(entry):
        if isinstance(entry, str):
            return sources[entry]
        return sources[entry["source"]] | {key: value for key, value in entry.items() if key != "source"}

    current = []
    for group in data["groups"]:
        scope = group["scope"]
        contest = {
            "government": "it-legislature-19",
            "archive": "it-politics-2022",
        }.get(scope, "it-next-politics")
        for item in group["records"]:
            record = {key: value for key, value in item.items() if key != "sources"}
            if discussion := item.get("discussion"):
                record["discussion"] = {
                    **discussion,
                    "positions": [
                        {**position, "source": evidence(position["source"])}
                        for position in discussion["positions"]
                    ],
                }
            current.append({
                "scope": scope, "contest": contest, "actor": group["id"], "actorName": group["name"],
                "partyIds": group.get("partyIds", []), "checkedOn": data["checkedOn"],
                **record, "sources": [evidence(ref) for ref in item["sources"]],
            })

    archive = json.loads(ARCHIVE.read_bytes())
    historical = [{
        "id": row["id"],
        "scope": "archive",
        "contest": "it-politics-2022",
        "actor": row["id"],
        "actorName": row["actorName"],
        "partyIds": row["partyIds"],
        "topics": [],
        "status": "deposited",
        "title": {"it": "Programma elettorale 2022", "en": "2022 election program"},
        "summary": {
            "it": "Documento classificato come programma elettorale nell’indice del Viminale per le politiche del 25 settembre 2022.",
            "en": "Document listed as an election program in the Interior Ministry index for the 25 September 2022 election.",
        } if row["id"] not in ARCHIVE_INDEX_ONLY else {
            "it": "Il Viminale registra il deposito del programma per le politiche del 25 settembre 2022. Il file Word del deposito non è accessibile.",
            "en": "The Interior Ministry records the program filing for the 25 September 2022 election. The filed Word document is unavailable.",
        },
        "checkedOn": archive["checkedOn"],
        "sources": [
            *({"kind": "archive", "label": "Ministero dell’Interno · Programma depositato", "url": url}
              for url in row["files"] if row["id"] not in ARCHIVE_INDEX_ONLY),
            {"kind": "archive", "label": "Elezioni trasparenti", "url": ARCHIVE_SITE},
            *([{
                "kind": "party",
                "label": "Partito Comunista dei Lavoratori · documento sul sito del partito",
                "url": "https://pclavoratori.it/7286-2/",
                "date": "2022-08-06",
            }] if row["id"] == "it-2022-list-32" else []),
        ],
    } for row in archive["records"]]

    combined = sorted([*current, *historical], key=lambda record: record["id"])
    if len(combined) != len({record["id"] for record in combined}):
        raise ValueError("Duplicate program record IDs")
    return {"schemaVersion": 1, "country": "IT", "records": combined}


def public_catalog(data):
    active = json.loads(PARTY_ACTIVITY.read_bytes())["evidence"]

    def included(record):
        if record["scope"] != "party":
            return True
        party_ids = record["partyIds"]
        subject = party_ids[0] if len(party_ids) == 1 else record["actor"]
        return subject in active

    return {**data, "records": [record for record in data["records"] if included(record)]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--seed", action="store_true")
    mode.add_argument("--refresh-archive", metavar="YYYY-MM-DD")
    args = parser.parse_args()
    if args.refresh_archive:
        from datetime import date
        checked_on = date.fromisoformat(args.refresh_archive).isoformat()
        ARCHIVE.write_bytes(json_bytes({"checkedOn": checked_on, "records": archive_index()}))

    data = catalog()
    public = public_catalog(data)
    payload = json_bytes(public)
    if args.check or args.seed:
        if not SNAPSHOT.exists() or SNAPSHOT.read_bytes() != payload:
            parser.exit(1, "Program snapshot is stale. Run python -m pipeline.program_catalog.\n")
    else:
        SNAPSHOT.write_bytes(payload)

    if args.seed:
        print(f"Seeded {rpc('seed_program_catalog', {'p_catalog': data})} catalog records.")
    counts = {scope: sum(item["scope"] == scope for item in public["records"])
              for scope in ("party", "coalition", "government", "archive")}
    print(f"Program catalog: {counts}")


if __name__ == "__main__":
    main()
