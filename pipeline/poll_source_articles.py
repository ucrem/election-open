"""Discover dated national polls from bounded, configured publisher listings."""

from datetime import date, datetime, timedelta
from io import BytesIO
import re
from urllib.parse import unquote, urljoin, urlsplit

from bs4 import BeautifulSoup
from pypdf import PdfReader
from pypdf.errors import PdfReadError


MONTHS = "gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre".split()
ITALIAN_DATE = rf"(\d{{1,2}})[°º]?\s+({'|'.join(MONTHS)})\s+(\d{{4}})"
NUMERIC_DATE = r"(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?!\d)"
VOTE = re.compile(r"intenzion[ei] di voto|orientament[oi] di voto|intention[s]? de vote|se si votasse oggi|come voterebbero|(?:quale|che) partit[oi] vot|peso (?:dei|di) partiti|elezioni (?:politiche|legislative)", re.I)
EXCLUDED = re.compile(r"\bsupermedia\b|\bmedia (?:ponderata|dei sondaggi|settimanale)\b|\bsondaggi (?:comunali|regionali)\b", re.I)
OPTIONS = {
    "Fratelli d’Italia": r"fratelli d['’]italia|fdi",
    "Partito Democratico": r"partito democratico|p[. ]?d[.]?",
    "Movimento 5 Stelle": r"movimento\s+5\s+stelle|m5s|cinque stelle",
    "Forza Italia": r"forza italia",
    "Lega": r"lega(?: italia federale)?",
    "Alleanza Verdi e Sinistra": r"(?:alleanza\s+)?verdi(?:\s+e\s+|\s*[-–]\s*|\s+)sinistra(?: italiana)?|avs",
    "Futuro Nazionale": r"futuro nazionale(?:\s+(?:di\s+)?vannacci)?",
    "Azione – Il Centro": r"azione(?:\s*[-–]\s*il centro)?|il centro(?:\s*[-–]\s*azione| di calenda)",
    "Italia Viva": r"italia viva(?:\s*[-–]\s*casa riformista)?",
    "+Europa": r"\+\s*europa|più europa",
    "Noi Moderati": r"noi moderati",
    "Sud chiama Nord": r"sud chiama nord(?:\s*[-–]\s*sindaci d['’]italia)?|cateno de luca",
    "Partito Liberaldemocratico": r"partito liberal\s*democratico|pld",
    "Progetto Civico Italia": r"progetto civico(?: italia|\s+\(onorato\))?",
    "Più Uno": r"più uno(?:\s+\([^)]{1,30}\))?",
    "Ora!": r"ora!",
    "Avanti PSI": r"avanti psi",
    "Altri centrosinistra": r"altri (?:centro\s*sinistra|di csx)",
    "Altre liste": r"altr[ei] (?:liste|partiti)(?! di)|altr[ao] (?:lista|partito)|altri(?=\s*:)|un autre parti\s*/\s*une autre liste",
    "UDC": r"udc",
}
MAJOR = {"Fratelli d’Italia", "Partito Democratico", "Movimento 5 Stelle", "Forza Italia"}
CONNECTOR = r"(?:(?:è|sono|va|salgono|sale|scende|resta|stabile|si|attesta|ferma|conferma|passa|risale|arretra|cala|ottiene|raccoglie|raccolgono|complessivamente|raggiunge|rimane|flessione|stima|quota|fermo|al|allo|all['’]|il|lo|con|del|dell['’]|all[a]?)\s*)"
BALLOT_SECTION = re.compile(r"^(?:le )?intenzioni di voto(?: (?:ai|dei) partiti)?$|^altr[ei] (?:partiti|intenzioni di voto)$", re.I)
SHARE = r"(\d{1,2}(?:[,.]\d+)?)\s*%"
PARTY_BOUNDARY = "|".join(f"(?:{alias})" for alias in OPTIONS.values())
PROSE_GAP = rf"(?:(?!(?:\b(?:{PARTY_BOUNDARY})(?!\w)))[^%.;:!?]){{0,90}}?"
FIGURE = re.compile(r"int(?:enzioni)?[._ -]*(?:di[._ -]*)?voto|ballot|orientamenti|barometro|liste|cluster17", re.I)


def parse_date(text):
    match = re.search(ITALIAN_DATE, text, re.I)
    if match:
        day, month, year = match.groups()
        return date(int(year), MONTHS.index(month.lower()) + 1, int(day))
    match = re.search(NUMERIC_DATE, text)
    if match:
        day, month, year = match.groups()
        return date(int(year), int(month), int(day))
    match = re.search(r"\b(\d{4})[-/](\d{2})[-/](\d{2})(?!\d)", text)
    if match:
        return date(*map(int, match.groups()))
    match = re.fullmatch(r"(\d{1,2})\.(\d{1,2})\.(\d{2})", text.strip())
    if match:
        day, month, year = map(int, match.groups())
        return date(2000 + year, month, day)
    return None


def publication_date(article, url, rolling):
    if rolling:
        for heading in article.select(".hero__date, article h2, time"):
            if found := parse_date(heading.get("datetime") or plain_text(heading)):
                return found, None
    for selector, attr in (
        ('meta[property="article:published_time"]', "content"),
        ('meta[itemprop="datePublished"]', "content"),
    ):
        element = article.select_one(selector)
        if not element:
            continue
        value = element[attr]
        if found := parse_date(value):
            timestamp = datetime.fromisoformat(value) if re.search(r"[T ]\d{2}:\d{2}", value) else None
            return found, timestamp.isoformat() if timestamp and timestamp.tzinfo else None
    for script in article.select('script[type="application/ld+json"]'):
        timestamp = re.search(r'"datePublished"\s*:\s*"([^"]+)"', script.string or "")
        if timestamp:
            found = parse_date(timestamp[1])
            value = datetime.fromisoformat(timestamp[1])
            return found, value.isoformat() if value.tzinfo else None
    if found := parse_date(urlsplit(url).path):
        return found, None
    for element in article.select("main time[datetime], article time[datetime]"):
        if found := parse_date(element["datetime"]):
            return found, None
    return None, None


def plain_text(section):
    return re.sub(r"\s+", " ", section.get_text(" ", strip=True))


def poll_details(content):
    text = plain_text(content)
    details = {}
    sample = re.search(r"(?:campione(?:\s+rappresentativo(?:\s+nazionale)?)?\s+di|dimensione campionaria:|intervistati:|\bsu)\s*([\d.]+)\s*(?:unità|soggetti|casi|persone|intervistat|intervist[e]|cittadini)", text, re.I)
    if sample:
        details["sampleSize"] = int(sample[1].replace(".", ""))
    modes = re.findall(r"\b(?:CATI|CAMI|CAWI|CAPI)\b", re.sub(r"(?<=\w)\.(?=\w)", "", text), re.I)
    if modes:
        details["mode"] = "/".join(dict.fromkeys(mode.upper() for mode in modes))
    fieldwork = re.search(
        rf"(?:tra il|dal|rilevazion[ei] del|il|esecuzione:|interviste:|field:)\s+(\d{{1,2}})[°º]?(?:\s+({'|'.join(MONTHS)}))?"
        rf"\s*(?:[-–]|e il|al)\s*{ITALIAN_DATE}", text, re.I,
    )
    if fieldwork:
        start, start_month, day, month, year = fieldwork.groups()
        details["fieldworkStart"] = parse_date(f"{start} {start_month or month} {year}").isoformat()
        details["fieldworkEnd"] = parse_date(f"{day} {month} {year}").isoformat()
    else:
        fixed = re.search(rf"(?:rilevazion[ei] del|(?:interviste|field) del)\s+{ITALIAN_DATE}", text, re.I)
        if fixed:
            details["fieldworkEnd"] = parse_date(fixed[0]).isoformat()
    undecided = {
        float(value.replace(",", ".")) for value in re.findall(
            r"(?:astenuti e indecisi|astenuti[-–]indecisi|indecisi e astenuti|non si esprime)[^%.;]{0,40}?(\d{1,2}(?:[.,]\d+)?)\s*%",
            text, re.I,
        )
    }
    if len(undecided) == 1:
        details["nonExpressedShare"] = undecided.pop()
    return details


def plausible_ballot(rows):
    return len(rows) >= 8 and MAJOR <= {row["label"] for row in rows}


def total(rows):
    return sum(row["share"] for row in rows)


def structured_rows(text, *, prose=False, partial=False):
    rows = []
    for label, alias in OPTIONS.items():
        term = rf"(?<![\w+])(?:{alias})(?!\w)"
        direct = re.findall(rf"{term}\s*(?:[:,–—(]\s*)?{CONNECTOR}{{0,5}}{SHARE}", text, re.I)
        if not direct and prose:
            direct = re.findall(
                rf"{term}{PROSE_GAP}(?:\b(?:al|allo|all['’]|del|quota|con il|con l['’]))\s*{SHARE}",
                text, re.I,
            )
        shares = {float(match.replace(",", ".")) for match in direct}
        if len(shares) > 1:
            return []
        if shares:
            rows.append({"label": label, "share": shares.pop()})
    if plausible_ballot(rows) and ((partial and 85 <= total(rows) <= 100.6) or abs(total(rows) - 100) <= 0.6):
        return rows
    return []


def listed_ballot(content):
    for heading in content.select("h2, h3, h4, strong, b"):
        if not BALLOT_SECTION.fullmatch(plain_text(heading)):
            continue
        paragraph = heading.find_parent("p")
        if paragraph is not None and plain_text(paragraph) == plain_text(heading):
            heading = paragraph
        ballot = heading.find_next_sibling()
        if ballot is None or ballot.name not in {"ul", "ol"}:
            continue
        rows = []
        for item in ballot.find_all("li", recursive=False):
            match = re.match(rf"([^:]+):\s*{SHARE}", plain_text(item))
            if not match:
                return []
            rows.append({"label": match[1].strip(), "share": float(match[2].replace(",", "."))})
        labels = {row["label"].casefold() for row in rows}
        if (
            len(rows) >= 8 and len(labels) == len(rows) and abs(total(rows) - 100) <= 0.21
            and all(any(re.match(OPTIONS[party], label, re.I) for label in labels) for party in MAJOR)
        ):
            return rows
    return []


def ballot_rows(content, channel=None):
    settings = channel or {}
    if settings.get("scenario"):
        return []
    if settings.get("explicitBallot") and (rows := listed_ballot(content)):
        return rows
    base = plain_text(content)
    if start := settings.get("ballotStart"):
        segment = re.search(start, base, re.I)
        if segment:
            base = base[segment.start():]
    if stop := settings.get("ballotStop"):
        base = re.split(stop, base, maxsplit=1, flags=re.I)[0]
    else:
        sections = [structured_rows(plain_text(item)) for item in content.select("ul, ol")
                    if len(item.find_all("li", recursive=False)) >= 8]
        complete = [rows for rows in sections if rows]
        if complete:
            return complete[0] if all(rows == complete[0] for rows in complete) else []
    selected = []
    for heading in content.select("h2, h3, h4, strong, b"):
        if settings.get("ballotStop"):
            break
        if not BALLOT_SECTION.fullmatch(plain_text(heading)):
            continue
        if heading.name in {"strong", "b"} and heading.parent.name == "p":
            heading = heading.parent
        for sibling in heading.find_next_siblings():
            if sibling.name in {"h2", "h3", "h4"} or (sibling.name == "p" and sibling.strong and plain_text(sibling) == plain_text(sibling.strong)):
                break
            if sibling.name in {"p", "ul", "ol", "table", "div"}:
                selected.append(plain_text(sibling))
    section = " ".join(selected)
    return (
        structured_rows(section) or structured_rows(section or base, prose=True)
        or structured_rows(base, prose=True, partial=True)
    )


def parse_article(url, page, channel, today, *, historical=False, recent=False):
    article = BeautifulSoup(page, "html.parser")
    heading = article.select_one("h1, h2.entry_title")
    meta = article.select_one('meta[property="og:title"]')
    if heading is None and meta is None:
        return None
    title = plain_text(heading) if heading else meta["content"]
    content = article.select_one(
        '[itemprop="articleBody"], .entry-content, .article__body, .ifq-post__content, .wp-block-post-content, .the_content_wrapper'
    ) or article.select_one("main, [role=main]") or article.body or article
    for item in content.select("script, style, nav, aside, footer, [aria-hidden=true]"):
        item.decompose()
    text = title + " " + plain_text(content)
    if EXCLUDED.search(title) or (channel.get("excludeTitle") and re.search(channel["excludeTitle"], title, re.I)):
        return None
    if not VOTE.search(text) and not historical:
        return None
    for key in ("require", "alsoRequire"):
        if channel.get(key) and not re.search(channel[key], text, re.I):
            return None
    if (not historical and sum(bool(re.search(alias, text, re.I)) for alias in OPTIONS.values()) < 4
            and not re.search(r"elezioni politiche|legislatives italiennes|intenzioni di voto (?:ai|dei) partiti", text, re.I)):
        return None
    if channel.get("publicationText"):
        published = next(
            (parse_date(plain_text(item)) for item in article.select(channel["publicationText"])
             if re.fullmatch(ITALIAN_DATE, plain_text(item), re.I)),
            None,
        )
        timestamp = None
    else:
        published, timestamp = publication_date(article, url, channel.get("adapter") == "rolling")
    details = poll_details(content)
    if historical and (known_end := channel.get("exampleFieldworkEnd", {}).get(url)):
        details["fieldworkEnd"] = known_end
        if published and published.isoformat() < known_end:
            published, timestamp = None, None
    end = details.get("fieldworkEnd")
    observed_date = published or (date.fromisoformat(end) if end else None)
    lookback = 180 if historical else 14 if recent else 42
    if not observed_date or not today - timedelta(days=lookback) <= observed_date <= today:
        return None
    if end and ((published and date.fromisoformat(end) > published) or details.get("fieldworkStart", end) > end):
        details.pop("fieldworkEnd", None)
        details.pop("fieldworkStart", None)
    results = ballot_rows(content, channel)
    if results:
        details.update(
            results=results, transcription="needs-review" if abs(total(results) - 100) <= 0.6 else "partial",
        )
    evidence = []
    national_report = None
    for item in content.select("a[href], img[src], img[data-src]"):
        address = urljoin(url, item.get("href") or item.get("data-src") or item.get("src"))
        parts = urlsplit(address)
        name = unquote(parts.path.rsplit("/", 1)[-1])
        if parts.scheme != "https" or not re.search(r"\.(?:pdf|jpe?g|png)$", name, re.I):
            continue
        if channel.get("nationalReport") and re.search(channel["nationalReport"], parts.path, re.I):
            national_report = address
        figure = item.find_parent("figure")
        caption = figure.find("figcaption") if figure else None
        label = " ".join((name, item.get("alt", ""), plain_text(caption) if caption else ""))
        if FIGURE.search(label) and address not in evidence:
            evidence.append(address)
        if len(evidence) == 6:
            break
    return {
        "surveyDate": details.get("fieldworkEnd", observed_date.isoformat()),
        "title": title, "url": url,
        "evidence": list(dict.fromkeys([national_report, *evidence])) if national_report else evidence,
        **({"publishedOn": published.isoformat()} if published else {}),
        **({"publishedAt": timestamp} if timestamp else {}), **details,
    }


def chart_rows(text):
    rows = []
    for label, alias in OPTIONS.items():
        match = re.search(rf"(?<![\w+])(?:{alias})(?!\w)[ \t]+(\d{{1,2}}[,.]\d+)(?!\d)", text, re.I)
        if match:
            rows.append({"label": label, "share": float(match[1].replace(",", "."))})
    if plausible_ballot(rows) and abs(total(rows) - 100) <= 0.6:
        return rows
    return []


def pdf_ballot(content):
    reader = PdfReader(BytesIO(content))
    candidates = []
    for page in reader.pages[:10]:
        layout = page.extract_text(extraction_mode="layout")
        # A standalone question is distinct from the demographic breakdowns.
        if not re.search(r"quale (?:partito|lista)|quel parti ou quelle liste|intenzioni di voto", layout, re.I):
            continue
        if rows := structured_rows(layout):
            candidates.append(rows)
    if candidates and all(rows == candidates[0] for rows in candidates):
        return candidates[0]
    return []


def pdf_national_estimates(content):
    reader = PdfReader(BytesIO(content))
    methodology = "\n".join(page.extract_text() for page in reader.pages[:3])
    details = poll_details(BeautifulSoup(methodology, "html.parser"))
    candidates = []
    for page in reader.pages:
        layout = page.extract_text(extraction_mode="layout", layout_mode_strip_rotated=True)
        if not re.match(r"\s*Intenzioni di voto\s*\n", layout, re.I):
            continue
        if not re.search(r"\bStima[ \t]{2,}Stima\b", layout):
            continue
        rows = [
            {"label": label.strip(), "share": float(current.replace(",", "."))}
            for label, current in re.findall(
                r"^[ \t]*(\S.*?)[ \t]{2,}(\d{1,2}[,.]\d)[ \t]{2,}\d{1,2}[,.]\d[ \t]{2,}[+\-−]?\d{1,2}[,.]\d[ \t]*$",
                layout, re.M,
            )
        ]
        if len(rows) >= 8 and abs(total(rows) - 100) <= 0.21:
            candidates.append(rows)
    return (candidates[0], details) if len(candidates) == 1 else ([], {})


def published_ballot(report, fetch, chart_text, channel):
    for chart in report["evidence"][:2]:
        path = urlsplit(chart).path.lower()
        try:
            if path.endswith(".pdf"):
                content = fetch(chart)
                if channel.get("nationalReport") and re.search(channel["nationalReport"], path, re.I):
                    rows, details = pdf_national_estimates(content)
                    if details.get("fieldworkEnd") != report["surveyDate"]:
                        continue
                    report.update(details)
                else:
                    rows = pdf_ballot(content)
            else:
                rows = chart_rows(chart_text(chart))
        except (OSError, ValueError, PdfReadError):
            continue
        if rows:
            report.update(results=rows, transcription="needs-review")
            return


def article_reports(channel, today, fetch, chart_text, *, include_history=False, known_urls=frozenset(), known_waves=frozenset()):
    listing_url = channel["url"]
    errors = []
    try:
        page = fetch(listing_url)
    except (OSError, ValueError) as error:
        errors.append(error)
        page = None
    if channel.get("adapter") == "rolling":
        if page and (report := parse_article(listing_url, page, channel, today, recent=not include_history)):
            if include_history or report["surveyDate"] not in known_waves:
                if not report.get("results"):
                    published_ballot(report, fetch, chart_text, channel)
                yield report
        if errors:
            raise errors[0]
        return
    candidates = {}
    if page:
        for link in BeautifulSoup(page, "html.parser").select("a[href]"):
            url = urljoin(listing_url, link["href"]).split("#")[0]
            location = urlsplit(url)
            if location.netloc != urlsplit(listing_url).netloc or url == listing_url:
                continue
            if channel.get("links") and not re.search(channel["links"], location.path, re.I):
                continue
            if not include_history:
                date_path = re.match(r"/\d{4}/\d{2}/\d{2}/", location.path)
                if date_path and parse_date(date_path[0]) < today - timedelta(days=14):
                    continue
                if url in known_urls:
                    continue
            label = plain_text(link) + " " + location.path.replace("-", " ")
            if re.search(channel["candidate"], label, re.I) and not EXCLUDED.search(label):
                candidates[url] = False
            if len(candidates) >= 4:
                break
    if include_history:
        candidates.update((url, True) for url in channel.get("examples", []))
    for url, historical in candidates.items():
        try:
            if report := parse_article(url, fetch(url), channel, today, historical=historical, recent=not include_history):
                if not channel.get("scenario") and (not report.get("results") or report.get("transcription") == "partial"):
                    published_ballot(report, fetch, chart_text, channel)
                yield report
        except (OSError, ValueError) as error:
            errors.append(error)
    if errors:
        raise errors[0]
