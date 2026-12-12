"""Import verified national voting-intention questions from the PCM archive."""

import argparse
from dataclasses import dataclass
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

from pipeline.acquisition_status import acquisition_issue, write_acquisition_status
from pipeline.build_camera_2022 import DATA, ROOT, normalize
from pipeline.poll_identity import new_editions
from pipeline.poll_source_catalog import SERIES, archive_key, archive_series, monitored_author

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


@dataclass(frozen=True)
class SourceArchiveQuery:
    series: str
    wave_date: date
    start: date
    has_fieldwork_end: bool

    @classmethod
    def from_wave(cls, wave):
        wave_date = date.fromisoformat(wave["surveyDate"])
        publications = wave["publications"]
        starts = [date.fromisoformat(item["fieldworkStart"]) for item in publications
                  if item.get("fieldworkStart") and item.get("fieldworkEnd") == wave["surveyDate"]]
        return cls(wave["series"], wave_date, min(starts, default=wave_date - timedelta(days=14)),
                   any(item.get("fieldworkEnd") == wave["surveyDate"] for item in publications))

    @property
    def key(self):
        return f"{self.series}:{self.wave_date}"

    def matches(self, series, end, published):
        return series == self.series and (end if self.has_fieldwork_end else published) == self.wave_date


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
    def __init__(self, *, documents_only=False, sources_only=False, source_query=None, capture_data=False):
        self.documents_only = documents_only
        self.sources_only = sources_only
        self.source_query = source_query
        self.capture_data = capture_data
        self.source_historical_checks = {}
        self.deadline = monotonic() + 75
        self.deposits = {}
        self.drafts = []
        self.pdfs = {}
        self.unavailable = []
        self.warnings = []
        self.complete = True
        self.latest_deposit_on = None
        self.already = set()
        self.discarded = []
        self.issues = []
        self.prior_deposits = {}
        self.refresh_pdf = None
        self.updated = set()

    def open(self, session, request):
        remaining = self.deadline - monotonic()
        if remaining <= 0:
            raise TimeoutError("Archive scan time limit reached")
        return session.open(request, timeout=min(remaining, 8))

    def add(self, pdf, **deposit):
        if len(pdf) > 16 * 1024 * 1024:
            raise UnsupportedReport("Official PDF exceeds the local review size limit")
        from pipeline.extract_poll_pdf import classify_pdf, inspect_pdf

        digest = sha256(pdf).hexdigest()
        kind, extracted = inspect_pdf(pdf) if self.capture_data else (classify_pdf(pdf), None)
        if self.capture_data and (extracted is None or extracted["status"] != "ready"):
            note = (extracted or {}).get("note") or "Quesito nazionale non classificato nel PDF."
            self.issues.append(acquisition_issue(
                "pcm", ValueError(f"Deposito {deposit['documentId']}: {note}"), stage="parsing",
            ))
        self.pdfs[digest] = pdf
        self.deposits[deposit["documentId"]] = {
            **deposit, "pdfSha256": digest, "pollKind": kind,
        }
        if extracted and extracted["status"] == "ready":
            poll = extracted["poll"]
            if not deposit["publishedAt"] or deposit["publishedAt"] == poll["publishedAt"]:
                self.drafts.append({
                    **{key: deposit[key] for key in ("documentId", "title", "pollster", "commissioner")},
                    **poll, "pdfSha256": digest, "averagePolicy": extracted["averagePolicy"],
                    "questionType": "party-vote",
                    "transcription": {"page": extracted["sourcePage"], "question": extracted["question"]},
                })

    def revisit(self, document_id, series_id, fieldwork_end):
        previous = self.prior_deposits.get(document_id)
        if previous is None:
            return
        try:
            pdf = self.refresh_pdf(previous["pdfSha256"])
        except (OSError, RuntimeError) as error:
            self.issues.append(acquisition_issue("pcm", error, stage="saving"))
            return
        if not pdf:
            self.issues.append(acquisition_issue(
                "pcm", ValueError(f"Deposito {document_id}: PDF in archivio non disponibile."), stage="saving",
            ))
            return
        record = {key: value for key, value in previous.items() if key != "pdfSha256"}
        if not record.get("sourceSeries") and series_id and fieldwork_end:
            record.update(sourceSeries=series_id, fieldworkEnd=fieldwork_end.isoformat())
        self.add(pdf, **record)
        candidate = self.deposits[document_id]
        if (candidate.get("sourceSeries") != previous.get("sourceSeries")
                or candidate.get("pollKind") != previous.get("pollKind")
                or any(draft["documentId"] == document_id for draft in self.drafts)):
            self.updated.add(document_id)
        else:
            del self.deposits[document_id]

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

    def result(self, since, polls, published_ids, previous, *, archive_only=False, discovery=False):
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
        result = {
            "checkedAt": checked_at,
            "since": since.isoformat(),
            "latestDepositOn": self.latest_deposit_on.isoformat() if self.latest_deposit_on else None,
            "sourceUrl": ARCHIVE,
            "complete": self.complete,
            "polls": list(parsed.values()),
            "deposits": ordered_deposits,
            "unavailable": self.unavailable,
            "warnings": self.warnings,
        }
        if archive_only:
            if not self.source_query:
                result["sourceArchiveCheck"] = {
                    key: result[key] for key in ("checkedAt", "latestDepositOn", "complete")
                }
            elif "sourceArchiveCheck" in previous:
                result["sourceArchiveCheck"] = previous["sourceArchiveCheck"]
            result["generalCheckedAt"] = previous.get("generalCheckedAt", previous.get("checkedAt"))
            for key in ("since", "latestDepositOn", "complete", "unavailable", "warnings"):
                if key in previous:
                    result[key] = previous[key]
            if not result["generalCheckedAt"]:
                result.update(since=None, latestDepositOn=None, complete=False, unavailable=[], warnings=[])
        elif "sourceArchiveCheck" in previous:
            result["sourceArchiveCheck"] = previous["sourceArchiveCheck"]
        if "discoveryThrough" in previous:
            result["discoveryThrough"] = previous["discoveryThrough"]
        if discovery:
            result["sourceArchiveCheck"] = {
                key: result[key] for key in ("checkedAt", "latestDepositOn", "complete")
            }
            result["sourceArchiveCheck"]["newDepositIds"] = sorted(
                self.deposits.keys() - previous_deposits.keys(), reverse=True,
            )
            if self.complete and self.latest_deposit_on and self.latest_deposit_on >= since:
                result["discoveryThrough"] = self.latest_deposit_on.isoformat()
        history_checks = {**previous.get("sourceHistoricalChecks", {}), **self.source_historical_checks}
        if history_checks:
            result["sourceHistoricalChecks"] = history_checks
        return result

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


def optional_archive_date(soup, suffix):
    item = soup.select_one(f'p[id$="ReadOnly_{suffix}"]')
    try:
        return archive_date(item.get_text(strip=True)) if item else None
    except ValueError:
        return None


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
            "NAZIONALEITALIA",
            "TUTTOILTERRITORIOITALIANO", "TUTTOILTERRITORIONAZIONALEITALIANO",
            "INTEROTERRITORIONAZIONALE", "RAPPRESENTARELAPOPOLAZIONEITALIANAMAGGIORENNE",
        })
    if normalize(field("Estensione_Territoriale")) not in national_areas:
        if review is not None:
            review.discarded.append((author, commissioner, "Ambito non nazionale"))
        return None
    population = normalize(field("Popolazione_Riferimento"))
    adult_sample = any(marker in population for marker in (
        "MAGGIORENN", "18ANNI", "AVENTEDIRITTOALVOTO", "AVENTIDIRITTOALVOTO",
    ))
    if review is None and not adult_sample:
        raise UnsupportedReport("Unrecognised national adult sample")
    pollster, commissioner = source or (author, commissioner)
    supported_series = source is not None
    if commissioner == "RTI · Realpolitik" and "REALPOLITIK" not in normalize(field("Mezzo_Comunic_massa")):
        if review is None:
            return None
        supported_series = False

    series_id = None
    if review is not None and adult_sample and monitored_author(author):
        medium = detail.select_one('p[id$="ReadOnly_Mezzo_Comunic_massa"]')
        series_id = archive_series(author, field("Committente"), medium.get_text(" ", strip=True) if medium else "")
    if review is not None and review.sources_only and not series_id:
        return None
    published = optional_archive_date(detail, "Data_Pubblicazione")
    fieldwork_end = optional_archive_date(detail, "DataRealizzazioneA")
    if review is not None and review.source_query and not review.source_query.matches(
        series_id, fieldwork_end, published
    ):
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
    possible_vote_question = review is not None and any(
        any(fragment in normalize(item.get("value", "")) for fragment in (
            "INTENZIONIDIVOTO", "QUALEPARTITOVOT", "PERQUALEPARTIT", "QUALELISTAVOT",
            "QUALELISTAPARTITODAREBBEILSUOVOTO", "QUALETRAQUESTELISTEOPARTITIVOT",
            "AQUALEDEISEGUENTIPARTITIDAREBBEILSUOVOTO",
            "COSAVOTEREBBEALLEPROSSIMEELEZIONIPOLITICHE", "CHIVOTEREBBESE",
            "SESIVOTASSEOGGIPERLEPOLITICHE", "COMEVOTEREBBE", "COMEINTENDEVOTARE",
        ))
        for item in all_questions
    )
    if not eligible and not possible_vote_question:
        if review is not None:
            review.discarded.append((author, commissioner, "Nessun quesito sul voto nazionale di lista riconosciuto"))
        return None
    if review is None and len(eligible) != 1:
        raise UnsupportedReport("Multiple potentially eligible ballot questions")

    _, headers, pdf = request(opener, "StampaSondaggio.aspx")
    identifier = re.search(r"\bSondaggio(\d+)\.pdf\b", headers.get("Content-Disposition", ""), re.I)
    if not identifier or not pdf.startswith(b"%PDF-"):
        raise UnsupportedReport("PDF ufficiale vuoto, illeggibile o senza identificativo")
    document_id = int(identifier.group(1))
    if document_id in known_ids:
        if review is not None:
            review.already.add(document_id)
            review.revisit(document_id, series_id, fieldwork_end)
        return None

    if review is not None:
        series = {}
        if series_id and fieldwork_end and fieldwork_end <= today:
            series = {"sourceSeries": series_id, "fieldworkEnd": fieldwork_end.isoformat()}
        review.add(
            pdf, documentId=document_id, title=field("Titolo"), pollster=pollster,
            commissioner=commissioner, publishedAt=published.isoformat() if published else None, **series,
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


def open_listing(review=None, archive_author=None):
    session = build_opener(HTTPCookieProcessor(CookieJar()))
    opener = partial(review.open, session) if review else partial(session.open, timeout=20)
    page(opener, ARCHIVE)
    url, listing = page(opener, LIST)
    source_query = review.source_query if review else None
    if archive_author or source_query:
        rows = listing.select('input[type="submit"][name*="_Row"][name$="_DataInserimento"]')
        if review is not None and rows:
            review.latest_deposit_on = archive_date(listing_row(rows[0])[0])
        search = listing.select_one('input[name$="$FiltriListaSondaggi"]')
        if not search:
            raise RuntimeError("The official archive search filter is unavailable")
        form = search.find_parent("form")
        fields = {element["name"]: element.get("value", "") for element in form.select('input[type="hidden"][name]')}
        fields[search["name"]] = search["value"]
        filters = {}
        if archive_author:
            fields["ctl00$Contenuto$sbxAutore"] = "Contiene"
            filters["Autore"] = archive_author
        if source_query:
            filters["DataRealizzazioneDa"] = source_query.start.strftime("%d/%m/%Y")
            filters["DataRealizzazioneA"] = source_query.wave_date.strftime("%d/%m/%Y")
        fields.update({f"ctl00$Contenuto${key}": value for key, value in filters.items()})
        url, listing = page(opener, urljoin(url, form.get("action") or url), fields, referer=url)
        for key, value in filters.items():
            field = listing.select_one(f'input[name$="${key}"]')
            if not field or field.get("value") != value:
                raise RuntimeError("The official archive did not apply the search filters")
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


def read_deposit(index, button, row, source, known_ids, today, review=None, archive_author=None):
    # The portal keeps the current deposit and question in the session.
    opener, url, listing = open_listing(review, archive_author) if archive_author else open_listing(review)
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


def scan(known_ids, today, since, pages, review=None, archive_author=None):
    opener, url, listing = open_listing(review, archive_author) if archive_author else open_listing(review)
    source_query = review.source_query if review else None
    series = SERIES[source_query.series] if source_query else None
    for index in range(pages):
        rows = listing.select('input[type="submit"][name*="_Row"][name$="_DataInserimento"]')
        if not rows:
            if source_query:
                return
            raise RuntimeError("Official archive listing did not return any deposits")
        for button in rows:
            row = listing_row(button)
            date_text, author, commissioner = row
            submitted = archive_date(date_text)
            if review is not None and (review.latest_deposit_on is None or submitted > review.latest_deposit_on):
                review.latest_deposit_on = submitted
            if submitted < since:
                return
            source = source_name(author, commissioner)
            if archive_author == "SWG" and source != ("SWG", "La7"):
                continue
            if series and not re.fullmatch(series["author"], archive_key(author)):
                continue
            if review is not None and review.sources_only and not monitored_author(author):
                continue
            if source is None and review is None:
                continue
            try:
                options = {"archive_author": archive_author} if archive_author else {}
                poll = read_deposit(index, button, row, source, known_ids, today, review, **options)
            except UnsupportedReport as error:
                if review is None:
                    print(f"{submitted} {author} / {commissioner}: needs review ({error})")
                else:
                    review.warnings.append(f"{submitted} · {author} / {commissioner}: {error}.")
                    review.issues.append(acquisition_issue("pcm", error, stage="parsing"))
                    review.fail("Alcune schede corrispondenti richiedono una verifica manuale.")
                continue
            except (TimeoutError, URLError) as error:
                if review is None:
                    raise
                review.fail("L’archivio ufficiale non ha risposto per tutti i depositi.")
                review.issues.append(acquisition_issue("pcm", error))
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
                error = ValueError(f"Controllo limitato alle prime {pages} pagine dell’archivio.")
                review.issues.append(acquisition_issue("pcm", error, stage="coverage"))
                review.fail(str(error))
            return
        url, listing = submit(opener, url, advance)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pages", type=int, default=5)
    parser.add_argument("--since", type=date.fromisoformat)
    parser.add_argument("--swg-only", action="store_true", help="Use the official author filter to look for SWG/La7 deposits")
    parser.add_argument("--sources-only", action="store_true", help="Look for official deposits for monitored source series")
    parser.add_argument("--discover", action="store_true", help="Find recent deposits from the last successful discovery")
    parser.add_argument("--source-series", choices=SERIES)
    parser.add_argument("--source-date", type=date.fromisoformat)
    parser.add_argument("--status-report")
    parser.add_argument("--revision-report", type=Path, help="Record suspected archive revisions without publishing them")
    operation = parser.add_mutually_exclusive_group()
    operation.add_argument("--dry-run", action="store_true")
    operation.add_argument("--review", action="store_true", help="Save a local review without writing published data")
    operation.add_argument("--review-db", action="store_true", help="Save a draft to the local Supabase database")
    args = parser.parse_args()
    if args.pages < 1:
        parser.error("--pages must be positive")
    if (args.swg_only or args.sources_only) and not args.review_db:
        parser.error("--swg-only and --sources-only require --review-db")
    if args.discover and (not args.review_db or args.sources_only or args.swg_only):
        parser.error("--discover requires --review-db and the unfiltered archive")
    if bool(args.source_series) != bool(args.source_date) or (args.source_series and not args.sources_only):
        parser.error("--source-series and --source-date must be used together with --sources-only")
    today = datetime.now(timezone.utc).date()
    if args.review_db:
        from pipeline.poll_database import load_pdf, rpc, save_review

        try:
            database = rpc("admin_poll_datasets")
        except (OSError, RuntimeError) as error:
            write_acquisition_status(args.status_report, complete=False, errors=1, new=None,
                                     issues=[acquisition_issue("pcm", error, stage="saving")])
            raise
        snapshot, history = database["current"], database["history"]
    else:
        snapshot = json.loads(SNAPSHOT.read_bytes())
        history = json.loads(HISTORY.read_bytes())
    scoped = args.swg_only or args.sources_only
    if args.discover:
        through = (database.get("review") or {}).get("discoveryThrough")
        # Revisit the preceding day for late entries and transient portal failures.
        since = args.since or (date.fromisoformat(through) - timedelta(days=1) if through else today - timedelta(days=7))
    elif scoped:
        since = args.since or today - timedelta(days=14)
    else:
        since = args.since or date.fromisoformat(snapshot["retrievedOn"]) - timedelta(days=7)
    known_ids = {row["documentId"] for data in (snapshot, history) for row in data["polls"]}
    if args.source_series:
        search_source_history(rpc, load_pdf, save_review, known_ids, today, args.pages,
                              target=(args.source_series, args.source_date.isoformat()))
        return
    if args.review or args.review_db:
        review = PollReview(documents_only=args.review_db, sources_only=args.sources_only, capture_data=args.discover)
        polls = []
        previous = database.get("review") if args.review_db else None
        existing_ids = known_ids | {deposit["documentId"] for deposit in (previous or {}).get("deposits", [])}
        if args.discover and previous:
            prepared = {poll["documentId"] for poll in previous.get("polls", [])}
            review.prior_deposits = {
                item["documentId"]: item for item in previous["deposits"]
                if item["documentId"] not in known_ids | prepared
            }
            review.refresh_pdf = load_pdf
        try:
            scan_options = {"archive_author": "SWG"} if args.swg_only else {}
            scan_ids = existing_ids if args.discover else known_ids
            polls.extend(scan(scan_ids.copy(), today, since, args.pages, review, **scan_options))
        except (URLError, TimeoutError, RuntimeError, ValueError, KeyError) as error:
            review.issues.append(acquisition_issue("pcm", error))
            review.fail(f"Controllo interrotto dall’archivio ufficiale ({error}).")
        polls.extend(review.drafts)
        if args.review_db:
            try:
                review.reuse_equivalent_pdfs(previous, polls, load_pdf)
                save_review(review.result(since, polls, known_ids, previous, archive_only=scoped, discovery=args.discover),
                            review.pdfs, previous)
            except (OSError, RuntimeError) as error:
                review.issues.append(acquisition_issue("pcm", error, stage="saving"))
                write_acquisition_status(args.status_report, complete=False, errors=len(review.issues), new=None,
                                         issues=review.issues, already=len(review.already), discarded=len(review.discarded))
                raise
            if args.discover:
                for draft in review.drafts:
                    if draft["documentId"] not in review.updated:
                        continue
                    try:
                        rpc("queue_admin_poll_extraction", {
                            "p_document_id": draft["documentId"], "p_pdf_digest": draft["pdfSha256"],
                        })
                    except (OSError, RuntimeError) as error:
                        review.issues.append(acquisition_issue("pcm", error, stage="saving"))
        else:
            review.save(since, polls, known_ids)
        if review.latest_deposit_on:
            print(f"Latest deposit visible in the official archive: {review.latest_deposit_on}")
        if not review.complete:
            print(f"The official archive check was partial ({len(review.unavailable)} unavailable deposits).")
        print(f"{len(review.deposits.keys() - existing_ids)} new official reports; {len(review.updated)} existing drafts updated")
        write_acquisition_status(
            args.status_report, complete=review.complete and not review.issues, errors=len(review.issues),
            new=len(review.deposits.keys() - existing_ids), review=len(review.deposits),
            already=len(review.already), discarded=len(review.discarded), recovered=len(review.updated), issues=review.issues,
            sources={"pcm": {
                "alreadyPresent": len(review.already), "discarded": len(review.discarded),
                "reasons": sorted({row[2] for row in review.discarded}),
                "latestObserved": review.latest_deposit_on.isoformat() if review.latest_deposit_on else None,
                "deposits": list(review.deposits.values()),
            }},
        )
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


def search_source_history(rpc, load_pdf, save_review, known_ids, today, pages, *, target):
    waves = rpc("admin_poll_sources")["waves"]
    wave = next((wave for wave in waves if (wave["series"], wave["surveyDate"]) == target), None)
    if wave is None:
        raise RuntimeError("The source wave is no longer available")
    query = SourceArchiveQuery.from_wave(wave)
    review = PollReview(documents_only=True, sources_only=True, source_query=query)
    review.deadline = monotonic() + 30
    try:
        list(scan(known_ids.copy(), today, date.min, pages, review))
    except (URLError, TimeoutError, RuntimeError) as error:
        review.fail(f"Ricerca storica interrotta dall’archivio ufficiale ({error}).")
    review.source_historical_checks[query.key] = {
        "checkedAt": datetime.now(timezone.utc).isoformat(),
        "complete": review.complete,
    }
    previous = rpc("admin_poll_datasets").get("review")
    review.reuse_equivalent_pdfs(previous, [], load_pdf)
    save_review(review.result(query.start, [], known_ids, previous, archive_only=True), review.pdfs, previous)
    print(f"{query.key}: {len(review.deposits)} reports, complete={review.complete}")


if __name__ == "__main__":
    main()
