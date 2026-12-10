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
from urllib.parse import quote, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from bs4 import BeautifulSoup
from pypdf import PdfReader

from pipeline.build import ROOT
from pipeline.poll_database import rpc
from pipeline.poll_source_catalog import CHANNELS, SERIES

LA7 = "https://tg.la7.it/listing/sondaggi"
SWG = "https://www.swg.it/osservatorio"
HOSTS = {"swg.it", "www.la7play.it", "la7play.it", "static.sky.it"} | {
    urlsplit(url).netloc for channel in CHANNELS.values()
    for url in [channel["url"], *channel.get("examples", [])]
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
    with build_opener(SourceRedirects()).open(request, timeout=9) as response:
        content = response.read(MAX_BYTES + 1)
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
    except (OSError, ValueError, subprocess.SubprocessError):
        return ""


def la7_report(url, today):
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
    chart_text = "\n".join(tesseract_text(image) for image in evidence)
    details = ballot_details(chart_text)
    return {
        "surveyDate": details.get("fieldworkEnd", published_at.date().isoformat()),
        "publishedAt": published_at.isoformat(),
        "title": title, "url": url, "evidence": evidence,
        **details,
    }


def la7_reports(today, *, known_urls=frozenset()):
    listing = BeautifulSoup(fetch(LA7), "html.parser")
    links = list(dict.fromkeys(
        urljoin(LA7, link["href"]) for link in listing.select('a[href*="/sondaggi/sondaggio-politico"]')
        if admitted_url(urljoin(LA7, link["href"]))
        and urlsplit(urljoin(LA7, link["href"])).netloc == "tg.la7.it"
    ))[:3]
    if not links:
        raise ValueError("Elenco dei sondaggi La7 non riconosciuto.")
    for url in links:
        if url not in known_urls and (report := la7_report(url, today)):
            yield report


def swg_reports(today, *, known_urls=frozenset()):
    listing = BeautifulSoup(fetch(SWG), "html.parser")
    link = listing.select_one('a[href*="/pa/attachment/"][href*="Radar"][href$=".pdf"]')
    if not link:
        raise ValueError("Il PDF Radar non è stato trovato.")
    url = urljoin(SWG, link["href"])
    url = quote(url, safe=":/?%&=.-_#")
    if url in known_urls:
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


def check_source(read, today):
    reports = []
    try:
        reports.extend(read(today))
        return reports, None
    except Exception as exc:
        print(f"{type(exc).__name__}: controllo fonte parziale", flush=True)
        return reports, "Controllo parziale o fonte non raggiungibile."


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


def main():
    from pipeline.acquisition_status import write_acquisition_status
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
    checked_at = datetime.now(timezone.utc).isoformat()
    from pipeline.poll_source_articles import article_reports

    channel_ids = list(dict.fromkeys(args.channel or CHANNELS))
    known_urls = {channel: set() for channel in channel_ids}
    known_waves = {channel: set() for channel in channel_ids}
    existing_waves = set()
    if args.record:
        rpc("configure_poll_source_series", {"p_series": list(SERIES.values())})
        if not args.include_history:
            for wave in rpc("admin_poll_sources")["waves"]:
                existing_waves.add((wave["series"], wave["surveyDate"]))
                for publication in wave["publications"]:
                    channel = publication["source"]
                    if channel in known_urls:
                        known_urls[channel].add(publication["url"])
                        known_waves[channel].add(wave["surveyDate"])
    specialized = {"la7": la7_reports, "swg": swg_reports}
    errors = 0
    observed_waves = set()
    with ThreadPoolExecutor(max_workers=10) as pool:
        checks = {}
        for channel in channel_ids:
            definition = CHANNELS[channel]
            adapter = specialized.get(definition.get("adapter"))
            if adapter:
                read = adapter if args.include_history else partial(adapter, known_urls=known_urls[channel])
            else:
                read = partial(
                    article_reports, definition, fetch=fetch, chart_text=tesseract_text,
                    include_history=args.include_history, known_urls=known_urls[channel], known_waves=known_waves[channel],
                )
            checks[pool.submit(check_source, read, today)] = channel
        for future in as_completed(checks):
            channel = checks[future]
            reports, error = future.result()
            errors += bool(error)
            if channel == "la7" and args.include_history:
                reports = [report for report in reports if report["surveyDate"] != PILOT["surveyDate"]]
                reports.append(PILOT)
            reports = source_transcriptions(channel, reports, include_history=args.include_history)
            reports = list({report["surveyDate"]: report for report in reversed(reports)}.values())
            series = CHANNELS[channel]["series"]
            observed_waves.update((series, report["surveyDate"]) for report in reports)
            if args.record:
                rpc("save_poll_source_check", {
                    "p_source": channel, "p_checked_at": checked_at,
                    "p_reports": [{**report, "series": series} for report in reports],
                    "p_error": error,
                })
            print(f"{channel}: {[(row['surveyDate'], len(row.get('results', []))) for row in reports]}", flush=True)
    write_acquisition_status(
        args.status_report, complete=not errors, errors=errors,
        new=len(observed_waves - existing_waves) if args.record and not args.include_history else None,
        review=len(observed_waves),
    )


if __name__ == "__main__":
    main()
