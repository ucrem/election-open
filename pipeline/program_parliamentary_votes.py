"""Index identifiable final votes for the approved-law catalog."""

import argparse
import csv
import gzip
import html
import io
import json
import re
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.error import HTTPError
from urllib.parse import urlencode, urljoin, urlsplit
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
INDEX = ROOT / "data/it/program-approved-laws.json"
CONFIRMED = ROOT / "data/it/program-parliamentary-confirmations.json"
SENATE_GROUPS = ROOT / "data/it/program-senate-group-confirmations.json"
OUTPUT = ROOT / "public/data/v1/it/program-parliamentary-votes.json"
CAMERA = "https://documenti.camera.it/apps/votazioni/votazionitutte/"
MIRROR = "https://www.ilsontvote.org/it/donnees"
POSITIONS = {"pour": "for", "contre": "against", "abstention": "abstained"}
CAMERA_NUMBERS = {"PRESENTI": "present", "VOTANTI": "voting", "MAGGIORANZA": "majority",
                  "FAVOREVOLI": "for", "CONTRARI": "against", "ASTENUTI": "abstained"}
CAMERA_BILL = re.compile(r"\b[DP]DL\s+(?:n\.\s*)?(\d+(?:-[A-Z]+)?)\b", re.I)
SENATE_OFFICIAL_VOTE = re.compile(
    r"https://(?:dati\.senato\.it/votazione/19-\d+-\d+\.html|"
    r"www\.senato\.it/leggi-e-documenti/disegni-di-legge/scheda-ddl/votazione"
    r"\?did=\d+&sessionId=\d+&voteId=\d+)"
)
SENATE_CONFIDENCE_SOURCE = re.compile(
    r"https://www\.senato\.it/(?:leg/19/BGT/Schede/Votel/\d{4}/vot_\d+\.htm|"
    r"service/PDF/PDFServer/BGT/\d+\.pdf#page=\d+)"
)
SENATE_BILL = re.compile(r"^Votazione finale:\s*S\.\s*(\d+(?:-\d+)*(?:-[A-Z]+)?)\b", re.I)
SENATE_PRESENT = {
    "ITSENATE-19-4780060": (128, "https://www.senato.it/leggi-e-documenti/disegni-di-legge/scheda-ddl/votazione?did=60495&sessionId=478&voteId=60"),
    "ITSENATE-19-4790001": (136, "https://www.senato.it/export/ddl/full/60599?leg=19"),
}
CAMERA_ROW = re.compile(
    r"<strong>(Votazione[^<]*)</strong>\s*(?:\(<em>titolo provvisorio</em>\)\s*)?"
    r"del\s+<strong>([\d/]+)</strong>.*?"
    r"<em>(.*?)</em>.*?<span class=\"nero\">(.*?)</span>.*?"
    r"La Camera\s+<strong>(Approva|Respinge)</strong>.*?"
    r"class=\"btn-scheda voto\" href=\"([^\"]+)\"",
    re.S | re.I,
)


def get(url, cache, key):
    file = cache / key if cache else None
    if file and file.is_file():
        return file.read_bytes()
    with urlopen(url, timeout=25) as response:
        data = response.read()
        if file:
            file.write_bytes(data)
        return data


def read_csv(name, cache):
    filename = f"{name}.csv.gz"
    data = get(f"{MIRROR}/fichier/it_{filename}", cache, filename)
    return csv.DictReader(io.StringIO(gzip.decompress(data).decode("utf-8-sig")))


def readings(law, source, cache, confirmed):
    try:
        page = get(f"{source}legge/?id={law['id']}", cache, f"{law['id']}.html").decode("utf-8")
    except HTTPError as error:
        if error.code != 404 or {vote["chamber"] for vote in confirmed} != {"chamber", "senate"}:
            raise
        page = ""
    bills = {}
    for branch in ("Camera", "Senato"):
        values = set(re.findall(rf'\\"numeroAtto{branch}\\":\\"(\d+(?:-[A-Z0-9]+)*)\\"', page))
        if len(values) == 1:
            bills[branch] = values.pop()
    for vote in confirmed:
        branch = "Camera" if vote["chamber"] == "chamber" else "Senato"
        bills.setdefault(branch, vote["act"].split(" ", 1)[1])
    if not bills:
        raise ValueError(f"No parliamentary act numbers for law {law['id']}")
    return law, bills


def base_bill(bill):
    return bill.rstrip("-ABCDEFGHIJKLMNOPQRSTUVWXYZ")


def camera_final_votes(year, cache):
    query = urlencode({"Legislatura": 19, "CDDNATURA": "FINALE", "CDDANNO": year,
                       "PAGESIZE": 200, "PagCorr": 1})
    data = get(f"{CAMERA}risultatiFinStream.asp?{query}", cache, f"camera-{year}.html")
    page = data.decode("iso-8859-1")
    found = []
    for heading, date, title, numbers, outcome, link in CAMERA_ROW.findall(page):
        bill = CAMERA_BILL.search(heading) or CAMERA_BILL.search(html.unescape(title))
        if not bill or outcome.lower() != "approva":
            continue
        values = {CAMERA_NUMBERS[key]: int(value) for key, value in re.findall(r"([A-Z]+)\s+(\d+)", numbers)
                  if key in CAMERA_NUMBERS}
        if len(values) != len(CAMERA_NUMBERS):
            continue
        source = urljoin(CAMERA, html.unescape(link))
        tally = {key: values.pop(key) for key in POSITIONS.values()}
        reference = re.search(r"RifVotazione=(\d+)_(\d+)", source, re.I)
        if not reference:
            continue
        session, number = map(int, reference.groups())
        found.append((bill[1], f"ITCAMERA-19-{session}{number:04d}", {
            "chamber": "chamber", "stage": "final", "act": f"A.C. {bill[1]}",
            "date": datetime.strptime(date, "%d/%m/%Y").date().isoformat(),
            "outcome": "approved", "totals": tally, "summary": values, "source": source,
        }))
    if not found:
        raise ValueError(f"No approved final votes in Camera {year}")
    return found


def senate_final_vote(row):
    bill = SENATE_BILL.match(row["titre"])
    origin = urlsplit(row["url_officielle"])
    source_id = re.fullmatch(r"/ddl/(\d+)", origin.path)
    if not bill or not source_id or origin.hostname != "dati.senato.it":
        return None
    tally = {"for": int(row["nb_pour"]), "against": int(row["nb_contre"]),
             "abstained": int(row["nb_abstentions"])}
    if sum(tally.values()) != int(row["nb_votants"]):
        return None
    summary = {"voting": int(row["nb_votants"])}
    if row["suffrages_requis"] and int(row["suffrages_requis"]) > 0:
        summary["majority"] = int(row["suffrages_requis"])
    # Add attendance only where the official report publishes a confirmed figure.
    url = f"https://www.senato.it/leggi-e-documenti/disegni-di-legge/scheda-ddl?did={source_id[1]}&tab=votazioni"
    if row["id"] in SENATE_PRESENT:
        summary["present"], url = SENATE_PRESENT[row["id"]]
    return bill[1], row["id"], {
        "chamber": "senate", "stage": "final", "act": f"A.S. {bill[1]}",
        "date": row["date_scrutin"], "outcome": "approved", "totals": tally,
        "summary": summary, "source": url,
    }


def latest_vote(votes, act, deadline, start):
    matching = [(reference, vote) for bill, reference, vote in votes.get(base_bill(act), ())
                if start <= vote["date"] <= deadline and ("-" not in act or bill == act)]
    if not matching:
        return None
    latest = max(vote["date"] for _, vote in matching)
    same_day = [(reference, vote) for reference, vote in matching if vote["date"] == latest]
    return same_day[0] if len(same_day) == 1 else None


def add_nominal_votes(selected, cache, roll_calls):
    names = {row["id"]: f"{row['prenom']} {row['nom']}".strip()
             for row in read_csv("parlementaires", cache)}
    groups = {row["id"]: row["sigle"] for row in read_csv("groupes", cache)}
    by_vote = defaultdict(dict)
    duplicates = set()
    for row in read_csv("votes", cache):
        key, person = row["scrutin_id"], row["parlementaire_id"]
        if key not in selected or row["position"] not in POSITIONS:
            continue
        if person in by_vote[key]:
            duplicates.add(key)
        by_vote[key][person] = row

    people = {}
    for key, vote in selected.items():
        ballots = by_vote[key]
        roll_call = roll_calls.get(key)
        if not ballots or not roll_call or roll_call["nominatif_incomplet"] == "t" or key in duplicates:
            continue
        counted = Counter(POSITIONS[row["position"]] for row in ballots.values())
        if any(counted[position] != votes for position, votes in vote["totals"].items()):
            continue
        if any(not names.get(person) for person in ballots):
            continue

        named = {position: [] for position in POSITIONS.values()}
        for person, row in sorted(ballots.items(), key=lambda item: names[item[0]].casefold()):
            position = POSITIONS[row["position"]]
            named[position].append(people.setdefault(person, len(people)))
        vote["individualVotes"] = named
        if vote["chamber"] == "chamber":
            grouped = defaultdict(Counter)
            for row in ballots.values():
                grouped[groups.get(row["groupe_id"])][POSITIONS[row["position"]]] += 1
            if any(group is not None for group in grouped):
                vote["groups"] = [
                    {"name": group, **{position: votes[position] for position in POSITIONS.values()}}
                    for group, votes in sorted(grouped.items(), key=lambda item: (item[0] is None, item[0] or ""))
                ]
    return [names[person] for person in people]


def event_key(vote):
    return vote["chamber"], vote["date"], vote["stage"], vote["act"], vote.get("article", 0)


def merge_confirmed(index, records, people, confirmations):
    laws = {str(law["id"]): law for law in index["laws"]}
    person_ids = {name.casefold(): position for position, name in enumerate(people)}
    reviewed_ids = set()
    for law_id, evidence in confirmations.items():
        law = laws[law_id]
        existing = {event_key(vote): vote for vote in records.get(law["id"], [])}
        for confirmed in evidence:
            vote = {key: value for key, value in confirmed.items() if key not in {"names", "previousStage"}}
            if not index["governmentStart"] <= vote["date"] <= law["date"]:
                raise ValueError(f"Confirmed vote outside the legislative period: {law_id}")
            event_id = vote.get("eventId")
            if event_id:
                tally = vote["totals"]
                summary = vote["summary"]
                voting = tally["for"] + tally["against"]
                if vote["chamber"] == "senate":
                    voting += tally["abstained"]
                if (
                    event_id in reviewed_ids or not vote["reading"] or not vote["session"]
                    or voting != summary["voting"] or sum(tally.values()) > summary["present"]
                    or not 0 < summary["majority"] <= tally["for"]
                ):
                    raise ValueError(f"Invalid confirmed totals or identifier: {event_id}")
                reviewed_ids.add(event_id)
            vote["outcome"] = "approved"
            chamber = vote["chamber"]
            key = event_key(vote)
            current = existing.get(key)
            previous_stage = confirmed.get("previousStage")
            if previous_stage:
                previous_key = event_key({**vote, "stage": previous_stage})
                previous = existing.pop(previous_key, None)
                current = current or previous
            if not current and event_id and vote["stage"] == "reading":
                # The archive calls the vote at the end of each reading a final vote.
                # An imported event can therefore need the confirmed stage on a full rebuild.
                imported_key = event_key({**vote, "stage": "final"})
                imported = existing.get(imported_key)
                if imported and not imported.get("eventId"):
                    current = existing.pop(imported_key)
            if current:
                if any(
                    position in current.get("totals", {}) and current["totals"][position] != total
                    for position, total in vote.get("totals", {}).items()
                ):
                    raise ValueError(f"Confirmed tally disagrees with imported vote: {law_id}, {chamber}")
                vote = {**current, **vote}
                if "summary" in confirmed:
                    vote["summary"] = {**current.get("summary", {}), **confirmed["summary"]}
            scrutiny = vote.get("scrutiny")
            if scrutiny in {"secret", "showOfHands"}:
                if "names" in confirmed or "groups" in confirmed:
                    raise ValueError(f"Nominal or group ballots on {scrutiny} vote: {law_id}, {key}")
                vote.pop("individualVotes", None)
                vote.pop("groups", None)

            if "names" in confirmed:
                individual = {}
                name_keys = [name.casefold() for names in confirmed["names"].values() for name in names]
                if len(set(name_keys)) != len(name_keys):
                    raise ValueError(f"Repeated official voter: {law_id}, {key}")
                for position, names in confirmed["names"].items():
                    if len(names) != vote.get("totals", {}).get(position) or len(set(names)) != len(names):
                        raise ValueError(f"Confirmed names do not reconcile: {law_id}, {position}")
                    individual[position] = []
                    for name in names:
                        person_id = person_ids.get(name.casefold())
                        if person_id is None:
                            person_id = len(people)
                            person_ids[name.casefold()] = person_id
                            people.append(name)
                        individual[position].append(person_id)
                vote["individualVotes"] = {**vote.get("individualVotes", {}), **individual}
            existing[key] = vote
        records[law["id"]] = list(existing.values())
        if any("reading" in vote or "previousStage" in vote for vote in evidence):
            records[law["id"]].sort(key=lambda vote: event_key(vote)[1:] + (vote["chamber"],))


def apply_senate_groups(records):
    """Publish Senate groups only when a dated official confirmation exists."""
    for events in records.values():
        for vote in events:
            if vote["chamber"] == "senate":
                vote.pop("groups", None)

    official_ids = set()
    for entry in json.loads(SENATE_GROUPS.read_bytes()):
        source = entry["source"]
        stage = entry.get("stage", "final")
        official_source = SENATE_OFFICIAL_VOTE.fullmatch(source) or (
            stage == "confidence" and SENATE_CONFIDENCE_SOURCE.fullmatch(source)
        )
        if not official_source or source in official_ids:
            raise ValueError(f"Missing or repeated official Senate vote identifier: {source}")
        official_ids.add(source)
        matches = [
            vote for vote in records.get(int(entry["lawId"]), [])
            if vote["chamber"] == "senate" and vote["stage"] == stage
            and vote["act"] == entry["act"] and vote["date"] == entry["date"]
        ]
        if len(matches) != 1:
            raise ValueError(f"No unique Senate vote for confirmed groups: {entry['act']}, {entry['date']}")
        vote, = matches
        groups = entry["groups"]
        positions = tuple(POSITIONS.values())
        nominal = vote.get("individualVotes", {})
        if (
            vote.get("scrutiny") in {"secret", "showOfHands"} or vote["stage"] == "showOfHands"
            or {position: len(nominal.get(position, [])) for position in positions} != vote.get("totals")
            or len(groups) != len({group["name"] for group in groups})
            or any(not group["name"] or any(group[position] < 0 for position in positions) for group in groups)
            or {position: sum(group[position] for group in groups) for position in positions} != vote.get("totals")
        ):
            raise ValueError(f"Official group totals do not reconcile for {entry['act']}")
        vote["groups"] = groups


def main(cache):
    index = json.loads(INDEX.read_text(encoding="utf-8"))
    confirmations = json.loads(CONFIRMED.read_text(encoding="utf-8"))
    catalog = index["laws"]
    years = sorted({law["date"][:4] for law in catalog})
    with ThreadPoolExecutor(max_workers=6) as pool:
        laws = list(pool.map(lambda law: readings(law, index["source"], cache,
                                                 confirmations.get(str(law["id"]), [])), catalog))
        camera = list(pool.map(lambda year: camera_final_votes(year, cache), years))
    roll_calls = {row["id"]: row for row in read_csv("scrutins", cache)
                  if row["legislature"] == "19"}
    votes = {"Camera": defaultdict(list), "Senato": defaultdict(list)}
    for season in camera:
        for bill, reference, vote in season:
            votes["Camera"][base_bill(bill)].append((bill, reference, vote))
    for row in roll_calls.values():
        if row["chambre"] == "ITSENATE" and row["sur_ensemble"] == "t" and row["sort"] == "adopté":
            result = senate_final_vote(row)
            if result:
                bill, reference, vote = result
                votes["Senato"][base_bill(bill)].append((bill, reference, vote))

    records = {}
    selected = {}
    for law, bills in laws:
        matched = [latest_vote(votes[branch], bill, law["date"], index["governmentStart"])
                   for branch, bill in bills.items()]
        picked = [item for item in matched if item is not None]
        if picked:
            records[law["id"]] = [vote for _, vote in picked]
            selected.update(picked)
    if not records or not any(vote["chamber"] == "senate" for vote in selected.values()):
        raise ValueError("The source join did not produce both Camera and Senato coverage")

    people = add_nominal_votes(selected, cache, roll_calls)
    merge_confirmed(index, records, people, confirmations)
    apply_senate_groups(records)
    sources = {
        "camera": {"url": CAMERA, "reuse": "https://creativecommons.org/licenses/by-sa/4.0/"},
        "senate": {"url": "https://dati.senato.it/sito/home", "reuse": "https://creativecommons.org/licenses/by/3.0/"},
        "rollCalls": {"url": MIRROR, "derived": "Nominal votes and Chamber group aggregations"},
    }
    write_index(sources, "https://creativecommons.org/licenses/by-sa/4.0/", people, records)


def write_index(sources, reuse, people, records, check=False):
    lines = [f"    {json.dumps(str(law))}: {json.dumps(votes, ensure_ascii=False, separators=(',', ':'))}"
             for law, votes in records.items()]
    content = ('{\n  "sources": ' + json.dumps(sources) + ',\n'
               + '  "reuse": ' + json.dumps(reuse) + ',\n'
               + '  "people": ' + json.dumps(people, ensure_ascii=False) + ',\n  "records": {\n'
               + ",\n".join(lines) + "\n  }\n}\n")
    if check:
        if OUTPUT.read_text(encoding="utf-8") != content:
            raise ValueError("Parliamentary index differs from the checked-in source confirmations")
        return
    with TemporaryDirectory(dir=OUTPUT.parent) as temp:
        temporary = Path(temp) / OUTPUT.name
        temporary.write_text(content, encoding="utf-8", newline="\n")
        temporary.replace(OUTPUT)
    published = [vote for votes in records.values() for vote in votes]
    print(f"{len(records)} laws, {Counter(vote['chamber'] for vote in published)}, "
          f"{sum('individualVotes' in vote for vote in published)} roll calls with published names")


def apply_confirmations(check=False):
    index = json.loads(INDEX.read_text(encoding="utf-8"))
    confirmations = json.loads(CONFIRMED.read_text(encoding="utf-8"))
    snapshot = json.loads(OUTPUT.read_text(encoding="utf-8"))
    records = {int(law): votes for law, votes in snapshot["records"].items()}
    merge_confirmed(index, records, snapshot["people"], confirmations)
    apply_senate_groups(records)
    snapshot["sources"]["rollCalls"]["derived"] = "Nominal votes and Chamber group aggregations"
    write_index(snapshot["sources"], snapshot["reuse"], snapshot["people"], records, check)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, help="Use and retain source responses under this directory")
    parser.add_argument("--apply-confirmations", action="store_true")
    parser.add_argument("--check", action="store_true", help="Verify offline that all confirmed events are published")
    args = parser.parse_args()
    if args.apply_confirmations or args.check:
        apply_confirmations(args.check)
    else:
        if args.cache:
            args.cache.mkdir(parents=True, exist_ok=True)
        main(args.cache)
