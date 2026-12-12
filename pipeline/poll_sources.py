"""Discover national vote publications from configured institutes and outlets."""

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timedelta, timezone
from functools import partial
from io import BytesIO
import json
import re
import shutil
import subprocess
from time import sleep
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from bs4 import BeautifulSoup
from pypdf import PdfReader

from pipeline.acquisition_status import acquisition_issue, write_acquisition_status
from pipeline.build import ROOT
from pipeline.poll_database import rpc
from pipeline.poll_source_catalog import CHANNELS, SERIES, archive_series

LA7 = "https://tg.la7.it/listing/sondaggi"
SWG = "https://www.swg.it/osservatorio"
HOSTS = {"swg.it", "www.la7play.it", "la7play.it", "static.sky.it"} | {
    urlsplit(url).netloc for channel in CHANNELS.values()
    for url in [channel["url"], *channel.get("listingUrls", []), *channel.get("examples", [])]
}
PILOT = json.loads((ROOT / "data/it/poll-source-swg-2026-12-07.json").read_bytes())
TRANSCRIPTIONS = json.loads((ROOT / "data/it/poll-source-transcriptions.json").read_bytes())
MAX_BYTES = 12 * 1024 * 1024
MONTHS = "gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre".split()
MONTH = "|".join(MONTHS)
ITALIAN_DATE = rf"(\d{{1,2}})\s+({MONTH})\s+(\d{{4}})"
OPTIONS = {
    "Partito Democratico": r"(?:partito|p\.)\s*democratico",
    "Movimento 5 Stelle": r"(?:movimento|mov\.)\s*5\s*stelle",
    "Alleanza Verdi e Sinistra": r"(?:alleanza\s*)?verdi\s*[-–e]\s*sinistra",
    "Italia Viva – Casa Riformista": r"italia viva\s*[-–]\s*(?:casa riformista|c\.\s*rif\.)",
    "+Europa": r"\+\s*europa",
    "Avanti PSI": r"avanti\s*[-–]?\s*psi",
    "Altri centrosinistra": r"altri\s+(?:centrosinistra|csx)",
    "Fratelli d’Italia": r"fratelli\s*d['’]\s*italia",
    "Forza Italia": r"forza italia",
    "Lega": r"lega",
    "Noi Moderati": r"noi moderati",
    "Sindaci d’Italia – Sud chiama Nord": r"(?:sindaci d['’]it\.?\s*[-–]\s*scn|sud chiama nord)",
    "Futuro Nazionale": r"futuro nazionale",
    "Il Centro – Azione": r"il centro\s*[-–]\s*azione",
    "Altre liste": r"(?:altre liste|altro partito)",
}


def admitted_url(url):
    parts = urlsplit(url)
    return parts.scheme == "https" and parts.netloc in HOSTS


class SourceRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not admitted_url(newurl):
            return None
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url):
    if not admitted_url(url):
        raise ValueError("Indirizzo esterno alla fonte configurata.")
    request = Request(quote(url, safe=":/?%&=.-_#"), headers={"User-Agent": "ElectionOpen public poll sources"})
    opener = build_opener(SourceRedirects())
    for attempt in range(2):
        try:
            with opener.open(request, timeout=9) as response:
                content = response.read(MAX_BYTES + 1)
            break
        except HTTPError as error:
            retry_after = error.headers.get("Retry-After")
            if attempt or error.code not in {408, 429, 500, 502, 503, 504}:
                raise
            if retry_after is not None and (not retry_after.isdecimal() or int(retry_after) > 3):
                raise
            sleep(int(retry_after) if retry_after is not None else 1)
        except (URLError, TimeoutError, ConnectionError):
            if attempt:
                raise
            sleep(1)
    if not content or len(content) > MAX_BYTES:
        raise ValueError("Documento vuoto o troppo grande.")
    return content


def italian_date(day, month, year):
    return date(int(year), MONTHS.index(month.lower()) + 1, int(day)).isoformat()


def shares_after(text, labels):
    rows = []
    for label, pattern in labels.items():
        match = re.search(rf"(?<!\w)(?:{pattern})[ \t]+(\d{{1,2}}[,.]\d)(?!\d)", text, re.I)
        if match:
            rows.append({"label": label, "share": float(match[1].replace(",", "."))})
    return rows


def ballot_details(text):
    # Keep incomplete or ambiguous OCR out of the structured ballot.
    rows = shares_after(text, OPTIONS)
    result = {}
    if len(rows) >= 12 and abs(sum(row["share"] for row in rows) - 100) <= 0.21:
        result.update(results=rows, transcription="needs-review")
    sample = re.search(r"campione(?:\s+rappresentativo\s+nazionale)?\s+di\s+([\d.]+)\s+soggetti", text, re.I)
    unexpressed = re.search(r"non\s+si\s+esprime\s+(\d{1,2})\s*%", text, re.I)
    modes = re.findall(r"\b(?:CATI|CAMI|CAWI)\b", text)
    if sample:
        result["sampleSize"] = int(sample[1].replace(".", ""))
    if unexpressed:
        result["nonExpressedShare"] = int(unexpressed[1])
    if modes:
        result["mode"] = "/".join(dict.fromkeys(modes))
    notes = re.sub(r"\n[&©]?\s*SWG[ \t]+", " ", text)
    fieldwork = re.search(
        rf"(?:esecuzione\s*:\s*|tra il\s+)(\d{{1,2}})(?:\s+({MONTH}))?"
        rf"\s*(?:[-–]|e\s+il)\s*{ITALIAN_DATE}",
        notes, re.I,
    )
    if fieldwork:
        start, start_month, end, month, year = fieldwork.groups()
        try:
            result.update(fieldworkStart=italian_date(start, start_month or month, year),
                          fieldworkEnd=italian_date(end, month, year))
        except ValueError:
            pass
    return result


def tesseract_text(url):
    exe = shutil.which("tesseract")
    if exe is None:
        return ""
    try:
        return subprocess.run(
            [exe, "stdin", "stdout", "--psm", "6"], input=fetch(url),
            capture_output=True, timeout=18, check=True,
        ).stdout.decode("utf-8", errors="replace")
    except subprocess.SubprocessError as error:
        raise ValueError("Lettura del grafico con OCR fallita.") from error


def la7_report(url, today, diagnostics=None):
    if url == PILOT["url"]:
        return PILOT
    article = BeautifulSoup(fetch(url), "html.parser")
    heading = article.select_one("h1")
    published = article.select_one("time[datetime]")
    if not heading or not published:
        raise ValueError("Titolo o data La7 non leggibili.")
    published_at = datetime.fromisoformat(published["datetime"])
    if published_at.date() < today - timedelta(days=14):
        return None
    title = heading.get_text(" ", strip=True)
    evidence = []
    for element in article.select("a[href], img[src]"):
        image = urljoin(url, element.get("href") or element["src"])
        path = urlsplit(image).path.lower()
        if (admitted_url(image) and "/styles/" not in path and "swg" in path
                and re.search(r"(?:stime|intenzioni|orientamenti)[^/]*\.(?:png|jpe?g)$", path)
                and image not in evidence):
            evidence.append(image)
    if not evidence and not (
        re.search(r"intenzioni di voto|orientamenti di voto", title, re.I)
        and re.search(r"\bSWG\b", article.get_text(" ", strip=True), re.I)
    ):
        return None
    evidence = evidence[:3]
    texts = []
    for image in evidence:
        try:
            texts.append(tesseract_text(image))
        except (OSError, ValueError) as error:
            if diagnostics is None:
                raise
            diagnostics.issue(error)
    chart_text = "\n".join(texts)
    details = ballot_details(chart_text)
    return {
        "surveyDate": details.get("fieldworkEnd", published_at.date().isoformat()),
        "publishedAt": published_at.isoformat(),
        "title": title, "url": url, "evidence": evidence,
        **details,
    }


def la7_reports(today, *, known_urls=frozenset(), diagnostics=None):
    listing = BeautifulSoup(fetch(LA7), "html.parser")
    links = list(dict.fromkeys(
        urljoin(LA7, link["href"]) for link in listing.select('a[href*="/sondaggi/sondaggio-politico"]')
        if admitted_url(urljoin(LA7, link["href"]))
        and urlsplit(urljoin(LA7, link["href"])).netloc == "tg.la7.it"
    ))[:3]
    if not links:
        raise ValueError("Elenco dei sondaggi La7 non riconosciuto.")
    for url in links:
        if url in known_urls:
            if diagnostics is not None:
                diagnostics.already.add(url)
            continue
        try:
            if report := la7_report(url, today, diagnostics):
                yield report
        except (OSError, ValueError) as error:
            if diagnostics is None:
                raise
            diagnostics.issue(error)


def swg_reports(today, *, known_urls=frozenset(), diagnostics=None):
    listing = BeautifulSoup(fetch(SWG), "html.parser")
    link = listing.select_one('a[href*="/pa/attachment/"][href*="Radar"][href$=".pdf"]')
    if not link:
        raise ValueError("Il PDF Radar non è stato trovato.")
    url = urljoin(SWG, link["href"])
    url = quote(url, safe=":/?%&=.-_#")
    if url in known_urls:
        if diagnostics is not None:
            diagnostics.already.add(url)
        return
    pdf = PdfReader(BytesIO(fetch(url)))
    for page in pdf.pages:
        text = page.extract_text()
        if not re.match(r"^\s*Intenzioni di Voto", text, re.I) or "NOTA INFORMATIVA" not in text:
            continue
        report_date = re.search(ITALIAN_DATE, text, re.I)
        if not report_date:
            continue
        survey_date = italian_date(*report_date.groups())
        if date.fromisoformat(survey_date) < today - timedelta(days=14):
            return
        layout = page.extract_text(extraction_mode="layout")
        notes = re.sub(r"[ \t]+", " ", text)
        details = ballot_details(layout)
        metadata = {k: v for k, v in ballot_details(notes).items() if k != "results" and k != "transcription"}
        yield {
            "surveyDate": survey_date, "title": f"Radar SWG · {report_date[0]}",
            "url": quote(url, safe=":/?%&=.-_#"), "evidence": [],
            **details, **metadata,
        }
        return
    raise ValueError("La pagina delle intenzioni di voto non è riconosciuta nel PDF Radar.")


class SourceCheck:
    def __init__(self, source):
        self.source = source
        self.already = set()
        self.discarded = {}
        self.issues = []

    def issue(self, error, *, stage=None):
        issue = acquisition_issue(self.source, error, stage=stage)
        if issue not in self.issues:
            self.issues.append(issue)


def check_source(read, today, check):
    reports = []
    try:
        reports.extend(read(today))
    except Exception as error:
        check.issue(error)
    return reports


def source_transcriptions(channel, reports, *, include_history=True):
    complete = []
    for transcription in TRANSCRIPTIONS:
        if transcription["source"] != channel:
            continue
        url = transcription["url"]
        record = {key: value for key, value in transcription.items() if key != "source"}
        observation = next((item for item in reports if item["url"] == url), None)
        if observation is not None or include_history:
            complete.append({**(observation or {}), **record})
    urls = {item["url"] for item in complete}
    return [*complete, *(item for item in reports if item["url"] not in urls)]


def publication_day(report):
    return report.get("publishedOn") or report.get("publishedAt", "")[:10]


def complete_observation(report):
    return (report.get("results") and report.get("transcription") != "partial"
            and report.get("fieldworkStart") and report.get("fieldworkEnd")
            and report.get("sampleSize") and report.get("mode"))


def observation_quality(report):
    return (report.get("transcription") == "verified", bool(complete_observation(report)),
            len(report.get("results", [])), bool(report.get("fieldworkEnd")))


def run_discovery(args, today, checked_at):
    from pipeline.poll_source_articles import article_reports

    channel_ids = list(dict.fromkeys(args.channel or CHANNELS))
    known = {channel: {} for channel in channel_ids}
    existing_waves = set()
    published_waves = {}
    if args.record:
        try:
            rpc("configure_poll_source_series", {"p_series": list(SERIES.values())})
            if not args.include_history:
                for wave in rpc("admin_poll_sources")["waves"]:
                    key = (wave["series"], wave["surveyDate"])
                    existing_waves.add(key)
                    for publication in wave["publications"]:
                        channel = publication["source"]
                        if channel in known:
                            known[channel][publication["url"], publication_day(publication)] = publication
                        day = publication_day(publication)
                        if day:
                            published_waves.setdefault((wave["series"], day), set()).add(key)
                datasets = rpc("admin_poll_datasets")
                for deposit in (datasets.get("review") or {}).get("deposits", []):
                    series = deposit.get("sourceSeries") or archive_series(deposit["pollster"], deposit["commissioner"], "")
                    if not (series and deposit.get("fieldworkEnd")):
                        continue
                    key = (series, deposit["fieldworkEnd"])
                    existing_waves.add(key)
                    if day := deposit.get("publishedAt"):
                        published_waves.setdefault((series, day), set()).add(key)
        except (OSError, RuntimeError) as error:
            write_acquisition_status(args.status_report, complete=False, errors=1, new=None,
                                     issues=[acquisition_issue("direct", error, stage="saving")])
            raise
    specialized = {"la7": la7_reports, "swg": swg_reports}
    checks = {channel: SourceCheck(channel) for channel in channel_ids}
    saved_waves = set()
    updated_waves = set()
    checked_sources = {}
    with ThreadPoolExecutor(max_workers=10) as pool:
        futures = {}
        for channel in channel_ids:
            definition = CHANNELS[channel]
            adapter = specialized.get(definition.get("adapter"))
            complete = [
                publication for publication in known[channel].values()
                if definition.get("scenario") or complete_observation(publication)
            ]
            known_urls = {publication["url"] for publication in complete}
            known_waves = {publication.get("fieldworkEnd") or publication_day(publication) for publication in complete}
            if adapter and args.include_history:
                read = adapter
            elif adapter:
                read = partial(adapter, known_urls=known_urls, diagnostics=checks[channel])
            else:
                read = partial(
                    article_reports, definition, fetch=fetch, chart_text=tesseract_text,
                    include_history=args.include_history, known_urls=known_urls,
                    known_waves=known_waves, diagnostics=checks[channel],
                )
            futures[pool.submit(check_source, read, today, checks[channel])] = channel
        for future in as_completed(futures):
            channel = futures[future]
            check = checks[channel]
            reports = future.result()
            if channel == "la7" and args.include_history:
                reports = [report for report in reports if report["surveyDate"] != PILOT["surveyDate"]]
                reports.append(PILOT)
            reports = source_transcriptions(channel, reports, include_history=args.include_history)
            series = CHANNELS[channel]["series"]
            by_date = {}
            dispositions = []
            for report in sorted(reports, key=observation_quality, reverse=True):
                day = publication_day(report)
                prior = known[channel].get((report["url"], day))
                same_publication = published_waves.get((series, day), set())
                key = (series, report["surveyDate"])
                wave_key = next(iter(same_publication)) if len(same_publication) == 1 and not report.get("fieldworkEnd") else key
                if report["surveyDate"] in by_date or (prior and observation_quality(report) <= observation_quality(prior)):
                    check.already.add(report["url"])
                    continue
                by_date[report["surveyDate"]] = report
                dispositions.append((wave_key, prior))
                if wave_key in existing_waves or wave_key in saved_waves:
                    check.already.add(report["url"])
                if day:
                    published_waves.setdefault((series, day), set()).add(wave_key)
            saved = False
            if args.record:
                try:
                    rpc("save_poll_source_check", {
                        "p_source": channel, "p_checked_at": checked_at,
                        "p_reports": [{**report, "series": series} for report in by_date.values()],
                        "p_error": "; ".join(dict.fromkeys(item["detail"] for item in check.issues))[:500] or None,
                    })
                    saved = True
                    for wave_key, prior in dispositions:
                        if prior or wave_key in existing_waves:
                            updated_waves.add(wave_key)
                        saved_waves.add(wave_key)
                except (OSError, RuntimeError) as error:
                    check.issue(error, stage="saving")
            checked_sources[channel] = {
                "alreadyPresent": len(check.already), "discarded": len(check.discarded),
                "reasons": sorted(set(check.discarded.values())),
                "latestObserved": max([row["surveyDate"] for row in reports] or [None]),
                "latestAcquired": max([
                    report.get("fieldworkEnd") or publication_day(report)
                    for report in [*known[channel].values(), *(by_date.values() if saved else [])]
                    if report.get("fieldworkEnd") or publication_day(report)
                ] or [None]),
                "publications": [
                    {"surveyDate": row["surveyDate"], "url": row["url"], "quotes": len(row.get("results", []))}
                    for row in reports
                ],
            }
            for item in check.issues:
                print(f"{channel}: {item['stage']} · {item['detail']}", flush=True)
            print(f"{channel}: {[(row['surveyDate'], len(row.get('results', []))) for row in reports]}", flush=True)
    issues = [item for check in checks.values() for item in check.issues]
    write_acquisition_status(
        args.status_report, complete=not issues, errors=len(issues),
        new=len(saved_waves - existing_waves) if args.record and not args.include_history else None,
        review=len(saved_waves), already=sum(len(check.already) for check in checks.values()),
        discarded=sum(len(check.discarded) for check in checks.values()), recovered=len(updated_waves),
        issues=issues, sources=checked_sources,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--status-report")
    parser.add_argument("--record", action="store_true", help="Save observations in the configured Supabase project.")
    parser.add_argument("--channel", choices=CHANNELS, nargs="+", help="Check only these configured channels")
    parser.add_argument("--include-history", action="store_true", help="Revisit known articles and load historical examples and transcriptions")
    args = parser.parse_args()
    try:
        today = datetime.now(ZoneInfo("Europe/Rome")).date()
    except ZoneInfoNotFoundError:
        today = date.today()
    run_discovery(args, today, datetime.now(timezone.utc).isoformat())


if __name__ == "__main__":
    main()
