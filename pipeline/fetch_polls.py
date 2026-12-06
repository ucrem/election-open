"""Import verified national voting-intention questions from the PCM archive."""

import argparse
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
from http.cookiejar import CookieJar
import json
import re
from time import sleep
from urllib.error import URLError
from urllib.parse import urlencode, urljoin, urlsplit
from urllib.request import HTTPCookieProcessor, Request, build_opener

from bs4 import BeautifulSoup

from pipeline.build_camera_2022 import DATA, normalize

ARCHIVE = "https://www.sondaggipoliticoelettorali.it/"
LIST = "ListaSondaggi.aspx?st=SONDAGGI"
SNAPSHOT = DATA / "national-polls.json"
HISTORY = DATA / "national-polls-history.json"
POLL_TYPES = {
    ("SWGSPA", "LA7"): ("SWG", "La7"),
    ("YOUTREND", "SKYTG24"): ("YouTrend", "Sky TG24"),
    ("ONLYNUMBERS", "RAIPORTAAPORTA"): ("Only Numbers", "Rai · Porta a Porta"),
    ("ONLYNUMBERS", "RTIRETITELEVISIVEITALIANESPA"): ("Only Numbers", "RTI · Realpolitik"),
}
PARTY_IDS = {
    "FRATELLIDITALIA": "it-ir-04",
    "PARTITODEMOCRATICO": "it-ir-29",
    "PDEMOCRATICO": "it-ir-29",
    "MOVIMENTO5STELLE": "it-ir-63",
    "MOV5STELLE": "it-ir-63",
    "FORZAITALIA": "it-ir-20",
    "FUTURONAZIONALE": "it-ir-78",
    "LEGA": "it-ir-41",
    "AZIONE": "it-ir-51",
    "ITALIAVIVA": "it-ir-52",
    "EUROPA": "it-ir-47",
    "NOIMODERATI": "it-ir-56",
    "AVANTIPSI": "it-ir-05",
    "SUDCHIAMANORD": "it-ir-67",
}
PARTY_QUESTION = {"INTENZIONIDIVOTO", "INTENZIONIDIVOTOALNETTODEGLIASTENUTI"}
SWG_QUESTION = "SEALLEPROSSIMEELEZIONIPOLITICHEIPARTITISIPRESENTASSERONELLESEGUENTICOALIZIONIQUALEPARTITO"
COALITION_QUESTION = "INTENZIONIDIVOTOPERCOALIZIONESULLASCHEDAELETTORALE"
NON_EXPRESSED = {
    "NONSIESPRIME", "INDECISIASTENSIONE", "INDECISIASTENUTI", "ASTENUTIEINDECISI",
}
SUBTOTALS = {"COALIZIONECENTROSINISTRA", "COALIZIONECENTRODESTRA"}
COALITION_OPTIONS = {
    "CENTROSINISTRA": "centre-left",
    "CENTRODESTRA": "centre-right",
    "FUTURONAZIONALE": "it-ir-78",
    "AZIONE": "it-ir-51",
    "ALTRI": "other",
    "ALTRALISTA": "other",
    "ALTRILISTE": "other",
}
ROW = re.compile(r"(.+?)\s+(\d{1,3}(?:[,.]\d+)?)\s*%?$")
SAMPLE = re.compile(r"(?:^|intervistati:\s*\(?)([\d.]+)\s+(?:casi|intervistati|interviste)\b", re.I)


class UnsupportedReport(ValueError):
    """The report requires manual review before it can enter the dataset."""


def archive_date(value):
    return datetime.strptime(value, "%d/%m/%Y").date()


def request(opener, path, fields=None):
    url = urljoin(ARCHIVE, path)
    if urlsplit(url).netloc != urlsplit(ARCHIVE).netloc:
        raise ValueError(f"Unexpected archive URL {url}")
    data = urlencode(fields).encode() if fields is not None else None
    headers = {"User-Agent": "ElectionOpen public poll archive importer"}
    for attempt in range(2 if data is None else 1):
        try:
            with opener.open(Request(url, data=data, headers=headers), timeout=20) as response:
                if urlsplit(response.url).netloc != urlsplit(ARCHIVE).netloc:
                    raise ValueError(f"Unexpected archive redirect {response.url}")
                return response.url, response.headers, response.read()
        except TimeoutError:
            if attempt or data is not None:
                raise


def page(opener, path, fields=None):
    url, _, content = request(opener, path, fields)
    return url, BeautifulSoup(content, "html.parser")


def submit(opener, current_url, button):
    form = button.find_parent("form")
    fields = {
        element["name"]: element.get("value", "")
        for element in form.select('input[type="hidden"][name]')
    }
    fields[button["name"]] = button.get("value", "")
    return page(opener, urljoin(current_url, form.get("action") or current_url), fields)


def load_field(soup, suffix):
    match = soup.select_one(f'p[id$="ReadOnly_{suffix}"]')
    if match is None or not match.get_text(strip=True):
        raise UnsupportedReport(f"Missing archive field {suffix}")
    return match


def source_name(pollster, commissioner):
    return POLL_TYPES.get((normalize(pollster), normalize(commissioner)))


def party_id(label):
    key = normalize(label)
    if any(fragment in key for fragment in ("CASARIFORMISTA", "ILCENTRO", "SINDACIDIT")):
        return None
    if key in PARTY_IDS:
        return PARTY_IDS[key]
    for prefix in ("FRATELLIDITALIA", "PARTITODEMOCRATICO", "MOVIMENTO5STELLE", "FORZAITALIA", "FUTURONAZIONALE", "LEGAITALIAFEDERALE"):
        if key.startswith(prefix):
            return PARTY_IDS["LEGA" if prefix == "LEGAITALIAFEDERALE" else prefix]
    return None


def vote_rows(answer, *, coalition=False, swg=False):
    results = []
    non_expressed = []
    lines = answer.get_text("\n", strip=True).splitlines()
    for line in lines:
        match = ROW.fullmatch(line.strip())
        if not match:
            raise UnsupportedReport(f"Unrecognised result line {line!r}")
        label, number = match.groups()
        share = float(number.replace(",", "."))
        if not 0 <= share <= 100:
            raise UnsupportedReport("Share outside the 0–100 range")
        key = normalize(label)
        if key in NON_EXPRESSED:
            non_expressed.append(share)
            continue
        if swg and key in SUBTOTALS:
            continue
        if coalition:
            option = COALITION_OPTIONS.get(key)
            if not option:
                raise UnsupportedReport(f"Unrecognised coalition option {label!r}")
            row = {"id": option, "label": label, "share": share}
        else:
            row = {"label": label, "share": share}
            matched = party_id(label)
            if matched:
                row["partyId"] = matched
        results.append(row)

    if len(non_expressed) != 1 and not (coalition and not non_expressed):
        raise UnsupportedReport("Expected a separate undecided/abstention share")
    identifiers = [row.get("id", row.get("partyId")) for row in results]
    ids = {identifier for identifier in identifiers if identifier}
    required = {"centre-left", "centre-right"} if coalition else {"it-ir-04", "it-ir-29", "it-ir-63", "it-ir-20"}
    if not required <= ids or len(ids) != sum(bool(identifier) for identifier in identifiers):
        raise UnsupportedReport("Missing expected options or duplicate party mappings")
    if abs(sum(row["share"] for row in results) - 100) > 0.21:
        raise UnsupportedReport("Expressed shares do not total 100 within rounding tolerance")
    return results, non_expressed[0] if non_expressed else None


def questions(soup):
    return soup.select('input[type="submit"][name*="_Row"][name$="_Domanda"]')


def read_question(opener, url, soup, button):
    expected = normalize(button.get("value", ""))
    selected = load_field(soup, "Domanda")
    if normalize(selected.get_text(" ", strip=True)) != expected:
        url, soup = submit(opener, url, button)
        selected = load_field(soup, "Domanda")
    if normalize(selected.get_text(" ", strip=True)) != expected:
        raise UnsupportedReport("The archive returned a different question")
    return load_field(soup, "Risposta")


def report(opener, url, detail, source, known_ids, today):
    def field(name):
        return load_field(detail, name).get_text(" ", strip=True)

    if source_name(field("Realizzatore"), field("Committente")) != source:
        raise UnsupportedReport("The archive returned a different survey")
    if normalize(field("Estensione_Territoriale")) not in {"ITALIA", "TOTALEITALIA", "NAZIONALE", "NAZIONALETOTALEITALIA"}:
        return None
    population = normalize(field("Popolazione_Riferimento"))
    if "MAGGIORENN" not in population and "18ANNI" not in population:
        raise UnsupportedReport("Unrecognised national adult sample")
    pollster, commissioner = source
    if commissioner == "RTI · Realpolitik" and "REALPOLITIK" not in normalize(field("Mezzo_Comunic_massa")):
        return None

    button = detail.select_one('input[type="submit"][name$="DomandeRisposte"]')
    if button is None:
        raise UnsupportedReport("No questions tab")
    question_url, question_page = submit(opener, url, button)
    all_questions = questions(question_page)
    swg = pollster == "SWG"
    eligible = [
        item for item in all_questions
        if normalize(item.get("value", "")) in PARTY_QUESTION
        or (swg and normalize(item.get("value", "")).startswith(SWG_QUESTION))
    ]
    if not eligible:
        return None
    if len(eligible) != 1:
        raise UnsupportedReport("Multiple potentially eligible ballot questions")

    _, headers, pdf = request(opener, "StampaSondaggio.aspx")
    identifier = re.search(r"\bSondaggio(\d+)\.pdf\b", headers.get("Content-Disposition", ""), re.I)
    if not identifier or not pdf.startswith(b"%PDF-"):
        raise UnsupportedReport("Missing official PDF or deposit identifier")
    document_id = int(identifier.group(1))
    if document_id in known_ids:
        return None

    question = read_question(opener, question_url, question_page, eligible[0])
    results, non_expressed = vote_rows(question, swg=swg)
    sample = SAMPLE.search(field("Campione_Intervistati"))
    mode = set(re.findall(r"\b(CATI|CAMI|CAWI|CAPI)\b", field("Metodo_Raccolta_Informazioni").upper().replace(".", "")))
    if not sample or not mode:
        raise UnsupportedReport("Unrecognised sample size or collection mode")
    size = int(sample.group(1).replace(".", ""))
    start = archive_date(field("DataRealizzazioneDa"))
    end = archive_date(field("DataRealizzazioneA"))
    published = archive_date(field("Data_Pubblicazione"))
    if not size or not start <= end <= published <= today:
        raise UnsupportedReport("Invalid sample size or fieldwork/publication dates")

    poll = {
        "documentId": document_id,
        "pdfSha256": sha256(pdf).hexdigest(),
        "title": field("Titolo"),
        "pollster": pollster,
        "commissioner": commissioner,
        "mode": "/".join(sorted(mode)),
        "sampleSize": size,
        "questionType": "party-vote-in-coalition-scenario" if swg else "party-vote",
        "fieldworkStart": start.isoformat(),
        "fieldworkEnd": end.isoformat(),
        "publishedAt": published.isoformat(),
        "nonExpressedShare": non_expressed,
        "results": results,
    }
    coalition = [item for item in all_questions if normalize(item.get("value", "")) == COALITION_QUESTION]
    if len(coalition) == 1:
        try:
            answer = read_question(opener, question_url, question_page, coalition[0])
            rows, _ = vote_rows(answer, coalition=True)
            poll["coalitionBallot"] = {"publicationUrl": ARCHIVE, "results": rows}
        except UnsupportedReport as error:
            print(f"Deposit {document_id}: coalition ballot needs review ({error})")
    return poll


def open_listing():
    opener = build_opener(HTTPCookieProcessor(CookieJar()))
    page(opener, ARCHIVE)
    url, listing = page(opener, LIST)
    return opener, url, listing


def next_page(listing):
    return listing.select_one('input[type="submit"][name$="_PaginaSuccessiva"]:not([disabled])')


def listing_row(button):
    row = button.find_parent("tr")
    return (
        button["value"],
        row.select_one('input[name$="_Realizzatore"]')["value"],
        row.select_one('input[name$="_Committente"]')["value"],
    )


def read_deposit(index, button, row, source, known_ids, today):
    # The portal keeps the current deposit and question in the session.
    opener, url, listing = open_listing()
    for _ in range(index):
        advance = next_page(listing)
        if advance is None:
            raise RuntimeError("Official archive pages changed during inspection")
        url, listing = submit(opener, url, advance)
    current = listing.find("input", attrs={"name": button["name"]})
    if current is None or listing_row(current) != row:
        raise RuntimeError("Official archive deposits changed during inspection")
    url, detail = submit(opener, url, current)
    return report(opener, url, detail, source, known_ids, today)


def scan(known_ids, today, since, pages):
    opener, url, listing = open_listing()
    for index in range(pages):
        rows = listing.select('input[type="submit"][name*="_Row"][name$="_DataInserimento"]')
        if not rows:
            raise RuntimeError("Official archive listing did not return any deposits")
        for button in rows:
            row = listing_row(button)
            date_text, author, commissioner = row
            submitted = archive_date(date_text)
            if submitted < since:
                return
            source = source_name(author, commissioner)
            if source is None:
                continue
            try:
                poll = read_deposit(index, button, row, source, known_ids, today)
            except UnsupportedReport as error:
                print(f"{submitted} {author} / {commissioner}: needs review ({error})")
                continue
            if poll:
                known_ids.add(poll["documentId"])
                yield poll
        advance = next_page(listing)
        if advance is None:
            return
        if index + 1 == pages:
            print(f"Reached the {pages}-page scan limit, use --pages to scan further back")
            return
        url, listing = submit(opener, url, advance)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pages", type=int, default=5)
    parser.add_argument("--since", type=date.fromisoformat)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    if args.pages < 1:
        parser.error("--pages must be positive")
    today = datetime.now(timezone.utc).date()
    snapshot = json.loads(SNAPSHOT.read_bytes())
    history = json.loads(HISTORY.read_bytes())
    since = args.since or date.fromisoformat(snapshot["retrievedOn"]) - timedelta(days=7)
    known_ids = {row["documentId"] for data in (snapshot, history) for row in data["polls"]}
    try:
        new_polls = list(scan(known_ids.copy(), today, since, args.pages))
    except (TimeoutError, URLError) as error:
        print(f"Archive request failed ({error}). Retrying with a new session.")
        sleep(3)
        new_polls = list(scan(known_ids.copy(), today, since, args.pages))
    for poll in new_polls:
        print(f"Eligible deposit {poll['documentId']}: {poll['pollster']} {poll['publishedAt']}")
    print(f"{len(new_polls)} new eligible reports")
    if new_polls and not args.dry_run:
        snapshot["retrievedOn"] = today.isoformat()
        snapshot["polls"] = sorted(
            [*snapshot["polls"], *new_polls],
            key=lambda poll: (poll["publishedAt"], poll["documentId"]),
        )
        temporary = SNAPSHOT.with_suffix(".tmp")
        temporary.write_bytes((json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n").encode())
        temporary.replace(SNAPSHOT)


if __name__ == "__main__":
    main()
