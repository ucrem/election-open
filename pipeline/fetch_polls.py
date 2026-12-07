"""Import verified national voting-intention questions from the PCM archive."""

import argparse
from datetime import date, datetime, timedelta, timezone
from functools import partial
from hashlib import sha256
from http.cookiejar import CookieJar
import json
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
from time import monotonic, sleep
from urllib.error import URLError
from urllib.parse import urlencode, urljoin, urlsplit
from urllib.request import HTTPCookieProcessor, Request, build_opener

from bs4 import BeautifulSoup

from pipeline.build_camera_2022 import DATA, ROOT, normalize
from pipeline.poll_identity import new_editions

ARCHIVE = "https://www.sondaggipoliticoelettorali.it/"
LIST = "ListaSondaggi.aspx?st=SONDAGGI"
SNAPSHOT = DATA / "national-polls.json"
HISTORY = DATA / "national-polls-history.json"
REVIEW_DIRECTORY = ROOT / ".local" / "poll-review"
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
UNDECIDED_AND_ABSTENTION = {
    "INDECISIASTENSIONE", "INDECISIEASTENSIONE", "INDECISIASTENUTI",
    "INDECISIEASTENUTI", "ASTENUTIINDECISI", "ASTENUTIEINDECISI",
}
NON_EXPRESSED = UNDECIDED_AND_ABSTENTION | {"NONSIESPRIME"}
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


def write_review_file(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with NamedTemporaryFile(dir=path.parent, delete=False) as file:
            temporary = Path(file.name)
            file.write(content)
        temporary.replace(path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def review_pdf_fingerprint(pdf):
    # The archive regenerates PDF timestamps and trailer IDs on each download.
    offset = pdf.rfind(b"\ntrailer")
    if offset < 0:
        return sha256(pdf).digest()
    body, trailer = pdf[:offset], pdf[offset:]
    info = re.search(rb"/Info\s+(\d+\s+\d+)\s+R\b", trailer)
    if info is not None:
        pattern = rb"(?m)^" + re.escape(info[1]) + rb" obj\s*<<[^<>]*>>\s*endobj\b"
        body = re.sub(pattern, lambda match: re.sub(
            rb"(/(?:CreationDate|ModDate)\()D:[^()]*\)", rb"\g<1>)", match[0],
        ), body, count=1)
    trailer = re.sub(rb"/ID\s*\[\s*<[a-fA-F0-9]+>\s*<[a-fA-F0-9]+>\s*\]", b"/ID []", trailer, count=1)
    return sha256(body + trailer).digest()


class PollReview:
    def __init__(self, *, documents_only=False):
        self.documents_only = documents_only
        self.deadline = monotonic() + 75
        self.deposits = {}
        self.pdfs = {}
        self.unavailable = []
        self.warnings = []
        self.complete = True

    def open(self, session, request):
        remaining = self.deadline - monotonic()
        if remaining <= 0:
            raise TimeoutError("Archive scan time limit reached")
        return session.open(request, timeout=min(remaining, 8))

    def add(self, pdf, **deposit):
        if len(pdf) > 16 * 1024 * 1024:
            raise UnsupportedReport("Official PDF exceeds the local review size limit")
        from pipeline.extract_poll_pdf import classify_pdf

        digest = sha256(pdf).hexdigest()
        self.pdfs[digest] = pdf
        self.deposits[deposit["documentId"]] = {
            **deposit, "pdfSha256": digest, "pollKind": classify_pdf(pdf),
        }

    def fail(self, message):
        self.complete = False
        if message not in self.warnings:
            self.warnings.append(message)

    def reuse_equivalent_pdfs(self, previous, polls, load_pdf):
        old_digests = {item["documentId"]: item["pdfSha256"] for item in (previous or {}).get("deposits", [])}
        for document_id, deposit in self.deposits.items():
            old_digest = old_digests.get(document_id)
            new_digest = deposit["pdfSha256"]
            if old_digest is None or old_digest == new_digest:
                continue
            old_pdf = load_pdf(old_digest)
            if old_pdf and review_pdf_fingerprint(old_pdf) == review_pdf_fingerprint(self.pdfs[new_digest]):
                deposit["pdfSha256"] = old_digest

        for poll in polls:
            if poll["documentId"] in self.deposits:
                poll["pdfSha256"] = self.deposits[poll["documentId"]]["pdfSha256"]
        self.pdfs = {
            digest: self.pdfs[digest] for digest in {item["pdfSha256"] for item in self.deposits.values()}
            if digest in self.pdfs
        }

    def result(self, since, polls, published_ids, previous):
        previous = previous or {"deposits": [], "polls": []}
        deposits = {
            item["documentId"]: item for item in previous["deposits"]
            if item["documentId"] not in published_ids
        }
        deposits.update(self.deposits)
        checked_at = datetime.now(timezone.utc).isoformat()
        previous_deposits = {row["documentId"]: row for row in previous["deposits"]}
        for document_id, deposit in self.deposits.items():
            earlier = previous_deposits.get(document_id)
            if earlier and earlier["pdfSha256"] == deposit["pdfSha256"]:
                if earlier.get("importedAt"):
                    deposits[document_id] = {**deposit, "importedAt": earlier["importedAt"]}
            else:
                deposits[document_id] = {**deposit, "importedAt": checked_at}
        parsed = {
            poll["documentId"]: poll for poll in previous["polls"]
            if poll["documentId"] in deposits
            and poll["pdfSha256"] == deposits[poll["documentId"]]["pdfSha256"]
        }
        parsed.update((poll["documentId"], poll) for poll in polls)
        ordered_deposits = sorted(
            deposits.values(),
            key=lambda item: (item["publishedAt"] or "", item["documentId"]),
            reverse=True,
        )
        return {
            "checkedAt": checked_at,
            "since": since.isoformat(),
            "sourceUrl": ARCHIVE,
            "complete": self.complete,
            "polls": list(parsed.values()),
            "deposits": ordered_deposits,
            "unavailable": self.unavailable,
            "warnings": self.warnings,
        }

    def save(self, since, polls, published_ids):
        path = REVIEW_DIRECTORY / "latest.json"
        previous = json.loads(path.read_bytes()) if path.exists() else None
        data = self.result(since, polls, published_ids, previous)
        for digest, pdf in self.pdfs.items():
            target = REVIEW_DIRECTORY / "pdf" / f"{digest}.pdf"
            if not target.exists():
                write_review_file(target, pdf)
        write_review_file(path, (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))


def archive_date(value):
    return datetime.strptime(value, "%d/%m/%Y").date()


def request(opener, path, fields=None, *, referer=None):
    url = urljoin(ARCHIVE, path)
    if urlsplit(url).netloc != urlsplit(ARCHIVE).netloc:
        raise ValueError(f"Unexpected archive URL {url}")
    data = urlencode(fields).encode() if fields is not None else None
    headers = {"User-Agent": "ElectionOpen public poll archive importer"}
    if referer is not None:
        headers["Referer"] = referer
    for attempt in range(2 if data is None else 1):
        try:
            with opener(Request(url, data=data, headers=headers)) as response:
                if urlsplit(response.url).netloc != urlsplit(ARCHIVE).netloc:
                    raise ValueError(f"Unexpected archive redirect {response.url}")
                return response.url, response.headers, response.read()
        except TimeoutError:
            if attempt or data is not None:
                raise


def page(opener, path, fields=None, *, referer=None):
    url, headers, content = request(opener, path, fields, referer=referer)
    return url, BeautifulSoup(content, "html.parser", from_encoding=headers.get_content_charset())


def submit(opener, current_url, button):
    form = button.find_parent("form")
    fields = {
        element["name"]: element.get("value", "")
        for element in form.select('input[type="hidden"][name]')
    }
    fields[button["name"]] = button.get("value", "")
    return page(opener, urljoin(current_url, form.get("action") or current_url), fields, referer=current_url)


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
            non_expressed.append((share, key))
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
    share, label = non_expressed[0] if non_expressed else (None, None)
    kind = "undecided-and-abstention" if label in UNDECIDED_AND_ABSTENTION else None
    return results, share, kind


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


def report(opener, url, detail, source, known_ids, today, review=None):
    def field(name):
        return load_field(detail, name).get_text(" ", strip=True)

    author, commissioner = field("Realizzatore"), field("Committente")
    if source and source_name(author, commissioner) != source:
        raise UnsupportedReport("The archive returned a different survey")
    national_areas = {"ITALIA", "TOTALEITALIA", "NAZIONALE", "NAZIONALETOTALEITALIA"}
    if review is not None and review.documents_only:
        national_areas.update({
            "TUTTOILTERRITORIOITALIANO", "TUTTOILTERRITORIONAZIONALEITALIANO",
            "INTEROTERRITORIONAZIONALE", "RAPPRESENTARELAPOPOLAZIONEITALIANAMAGGIORENNE",
        })
    if normalize(field("Estensione_Territoriale")) not in national_areas:
        return None
    population = normalize(field("Popolazione_Riferimento"))
    adult_sample = "MAGGIORENN" in population or "18ANNI" in population
    if review is None and not adult_sample:
        raise UnsupportedReport("Unrecognised national adult sample")
    pollster, commissioner = source or (author, commissioner)
    supported_series = source is not None
    if commissioner == "RTI · Realpolitik" and "REALPOLITIK" not in normalize(field("Mezzo_Comunic_massa")):
        if review is None:
            return None
        supported_series = False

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
    possible_vote_question = review is not None and any(
        any(fragment in normalize(item.get("value", "")) for fragment in (
            "INTENZIONIDIVOTO", "QUALEPARTITOVOT", "PERQUALEPARTIT", "QUALELISTAVOT",
            "QUALELISTAPARTITODAREBBEILSUOVOTO", "QUALETRAQUESTELISTEOPARTITIVOT",
        ))
        for item in all_questions
    )
    if not eligible and not possible_vote_question:
        return None
    if review is None and len(eligible) != 1:
        raise UnsupportedReport("Multiple potentially eligible ballot questions")

    _, headers, pdf = request(opener, "StampaSondaggio.aspx")
    identifier = re.search(r"\bSondaggio(\d+)\.pdf\b", headers.get("Content-Disposition", ""), re.I)
    if not identifier or not pdf.startswith(b"%PDF-"):
        raise UnsupportedReport("Missing official PDF or deposit identifier")
    document_id = int(identifier.group(1))
    if document_id in known_ids:
        return None

    if review is not None:
        published_text = detail.select_one('p[id$="ReadOnly_Data_Pubblicazione"]')
        try:
            published = archive_date(published_text.get_text(strip=True)).isoformat() if published_text else None
        except ValueError:
            published = None
        review.add(
            pdf, documentId=document_id, title=field("Titolo"), pollster=pollster,
            commissioner=commissioner, publishedAt=published,
        )
        if review.documents_only or not supported_series or len(eligible) != 1 or not adult_sample:
            return None

    question = read_question(opener, question_url, question_page, eligible[0])
    results, non_expressed, non_expressed_kind = vote_rows(question, swg=swg)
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
        **({"nonExpressedKind": non_expressed_kind} if non_expressed_kind else {}),
        "results": results,
    }
    coalition = [item for item in all_questions if normalize(item.get("value", "")) == COALITION_QUESTION]
    if len(coalition) == 1:
        try:
            answer = read_question(opener, question_url, question_page, coalition[0])
            rows, _, _ = vote_rows(answer, coalition=True)
            poll["coalitionBallot"] = {"publicationUrl": ARCHIVE, "results": rows}
        except UnsupportedReport as error:
            if review is None:
                print(f"Deposit {document_id}: coalition ballot needs review ({error})")
            else:
                review.warnings.append(f"Deposito {document_id}: quesito sulle coalizioni da verificare ({error}).")
    return poll


def open_listing(review=None):
    session = build_opener(HTTPCookieProcessor(CookieJar()))
    opener = partial(review.open, session) if review else partial(session.open, timeout=20)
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


def read_deposit(index, button, row, source, known_ids, today, review=None):
    # The portal keeps the current deposit and question in the session.
    opener, url, listing = open_listing(review)
    for _ in range(index):
        advance = next_page(listing)
        if advance is None:
            raise RuntimeError("Official archive pages changed during inspection")
        url, listing = submit(opener, url, advance)
    current = listing.find("input", attrs={"name": button["name"]})
    if current is None or listing_row(current) != row:
        raise RuntimeError("Official archive deposits changed during inspection")
    url, detail = submit(opener, url, current)
    return report(opener, url, detail, source, known_ids, today, review)


def scan(known_ids, today, since, pages, review=None):
    opener, url, listing = open_listing(review)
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
            if source is None and review is None:
                continue
            try:
                poll = read_deposit(index, button, row, source, known_ids, today, review)
            except UnsupportedReport as error:
                if review is None:
                    print(f"{submitted} {author} / {commissioner}: needs review ({error})")
                else:
                    review.warnings.append(f"{submitted} · {author} / {commissioner}: {error}.")
                continue
            except (TimeoutError, URLError) as error:
                if review is None:
                    raise
                review.fail("L’archivio ufficiale non ha risposto per tutti i depositi.")
                review.unavailable.append({
                    "submittedAt": submitted.isoformat(), "pollster": author,
                    "commissioner": commissioner,
                    "reason": "Tempo di risposta superato" if isinstance(error, TimeoutError) else "Scheda non raggiungibile",
                })
                continue
            if poll:
                known_ids.add(poll["documentId"])
                yield poll
        advance = next_page(listing)
        if advance is None:
            return
        if index + 1 == pages:
            if review is None:
                print(f"Reached the {pages}-page scan limit, use --pages to scan further back")
            else:
                review.fail(f"Controllo limitato alle prime {pages} pagine dell’archivio.")
            return
        url, listing = submit(opener, url, advance)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pages", type=int, default=5)
    parser.add_argument("--since", type=date.fromisoformat)
    parser.add_argument("--revision-report", type=Path, help="Record suspected archive revisions without publishing them")
    operation = parser.add_mutually_exclusive_group()
    operation.add_argument("--dry-run", action="store_true")
    operation.add_argument("--review", action="store_true", help="Save a local review without writing published data")
    operation.add_argument("--review-db", action="store_true", help="Save a draft to the local Supabase database")
    args = parser.parse_args()
    if args.pages < 1:
        parser.error("--pages must be positive")
    today = datetime.now(timezone.utc).date()
    if args.review_db:
        from pipeline.poll_database import load_pdf, rpc, save_review

        database = rpc("admin_poll_datasets")
        snapshot, history = database["current"], database["history"]
    else:
        snapshot = json.loads(SNAPSHOT.read_bytes())
        history = json.loads(HISTORY.read_bytes())
    since = args.since or date.fromisoformat(snapshot["retrievedOn"]) - timedelta(days=7)
    known_ids = {row["documentId"] for data in (snapshot, history) for row in data["polls"]}
    if args.review or args.review_db:
        review = PollReview(documents_only=args.review_db)
        polls = []
        try:
            polls.extend(scan(known_ids.copy(), today, since, args.pages, review))
        except (URLError, TimeoutError, RuntimeError) as error:
            review.fail(f"Controllo interrotto dall’archivio ufficiale ({error}).")
        if args.review_db:
            previous = database.get("review")
            review.reuse_equivalent_pdfs(previous, polls, load_pdf)
            save_review(review.result(since, polls, known_ids, previous), review.pdfs, previous)
        else:
            review.save(since, polls, known_ids)
        print(f"{len(review.deposits)} official reports downloaded for local review")
        return
    try:
        candidates = list(scan(set(), today, since, args.pages))
    except (TimeoutError, URLError) as error:
        print(f"Archive request failed ({error}). Retrying with a new session.")
        sleep(3)
        candidates = list(scan(set(), today, since, args.pages))
    revisions = []
    new_polls = list(new_editions([*history["polls"], *snapshot["polls"]], candidates, revisions))
    if args.revision_report is not None:
        report = {"checkedAt": datetime.now(timezone.utc).isoformat(), "revisions": revisions}
        write_review_file(args.revision_report, (json.dumps(report, indent=2) + "\n").encode())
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
