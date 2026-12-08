"""Check public program sources and flag changes for editorial review."""

import argparse
from hashlib import sha256
import json
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree

from bs4 import BeautifulSoup

from pipeline.poll_database import rpc

TARGETS = (
    ("viminale-programs", "Ministero dell’Interno · Elezioni trasparenti", "https://dait.interno.gov.it/elezioni/trasparenza"),
    ("fdi-program", "Fratelli d’Italia · accordo quadro", "https://www.fratelli-italia.it/programmacentrodestra/"),
    ("forza-italia-program", "Forza Italia · iniziative programmatiche", "https://forzaitalia.it/forza-italia-forza-di-governo/"),
    ("lega-program", "Lega · priorità per la manovra", "https://legaonline.it/la-settimana-leghista-37/"),
    ("pd-program", "Partito Democratico · intervista originale a Elly Schlein", "https://www.ilmessaggero.it/politica/schlein_programma_governo_energia_sanita_lavoro_sicurezza_giorgia_meloni-9694413.html"),
    ("m5s-program", "Movimento 5 Stelle · NOVA", "https://www.movimento5stelle.eu/nova2026/"),
    ("avs-program", "Alleanza Verdi e Sinistra · Decidiamo", "https://decidiamo.com/assemblies/conferencia-avs"),
    ("futuro-program", "Futuro Nazionale · base programmatica", "https://futuronazionale.it/wp-content/uploads/2026/09/GIUSTIFICATO_SLOT-1-e-2_Base-Programmatica-di-Futuro-Nazionale-24-agosto-2026.pdf"),
    ("azione-program", "Azione · Il Centro", "https://www.azione.it/diversi-da-loro/"),
    ("coalition-program", "+Europa · tavolo programmatico", "https://www.piueuropa.eu/centrosinistra_avviato_il_tavolo_per_il_programma_comune_obiettivo_concludere_entro_novembre"),
    ("government-program", "Presidenza del Consiglio · attuazione del programma", "https://www.programmagoverno.gov.it/it/banche-dati/"),
    ("budget-2027", "Camera · iter del bilancio 2027", "https://www.camera.it/leg19/126?idDocumento=3174-bis&leg=19&tab=1"),
)
MAX_BYTES = 8 * 1024 * 1024
COALITION_FEED = "https://www.piueuropa.eu/news.rss"
SOURCE_ERRORS = (OSError, ValueError)


def fetch_source(url, accept=None):
    headers = {"User-Agent": "ElectionOpen public source verification"}
    if accept:
        headers["Accept"] = accept
    request = Request(url, headers=headers)
    with urlopen(request, timeout=16) as response:
        if response.headers.get("cf-mitigated") == "challenge":
            raise ValueError("Pagina di verifica Cloudflare")
        if response.status != 200:
            raise ValueError(f"Risposta inattesa: HTTP {response.status}")
        body = response.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise ValueError("Source exceeds the response limit")
        if not body:
            raise ValueError("Empty source response")
        return body, response.headers.get_content_type()


def content_digest(content, heading=None):
    text = " ".join(content.stripped_strings)
    if len(text) < 70:
        raise ValueError("Source returned an incomplete page")
    links = [anchor["href"] for anchor in content.select("a[href]") if not anchor["href"].startswith("#")]
    payload = [text, links] if heading is None else [" ".join(heading.split()), " ".join(text.split()), links]
    return sha256(json.dumps(payload, ensure_ascii=False).encode()).hexdigest()


def source_digest(url, selector=None, title_selector=None):
    body, kind = fetch_source(url, "text/html,application/xhtml+xml" if selector else None)
    if kind in {"text/html", "application/xhtml+xml"}:
        soup = BeautifulSoup(body, "html.parser")
        for element in soup.find_all(["script", "style", "noscript", "nav", "footer", "form"]):
            element.decompose()
        content = soup.select_one(selector) if selector else soup.select_one("main") or soup.select_one("article") or soup.body
        title = soup.select_one(title_selector) if title_selector else None
        if content is None or (title_selector and title is None):
            raise ValueError("Source has no normal page content")
        return content_digest(content, title.get_text(" ", strip=True) if title else None)
    if selector:
        raise ValueError("Source did not return an article")
    return sha256(body).hexdigest()


def coalition_feed_digest(url):
    body, _ = fetch_source(COALITION_FEED, "application/rss+xml,application/xml,text/xml;q=0.9")
    try:
        feed = ElementTree.fromstring(body)
    except ElementTree.ParseError as error:
        raise ValueError("Il feed di +Europa non è un RSS valido") from error

    def article_key(link):
        parsed = urlsplit(link)
        return parsed.netloc.lower(), parsed.path.rstrip("/")

    for item in feed.findall("./channel/item"):
        if article_key(item.findtext("link", "")) != article_key(url):
            continue
        title = item.findtext("title", "").strip()
        if title:
            content = BeautifulSoup(item.findtext("description", ""), "html.parser")
            return content_digest(content, title)
    raise ValueError("Il comunicato non è presente nel feed ufficiale di +Europa")


def describe_failure(error):
    if isinstance(error, HTTPError):
        challenge = " (pagina di verifica Cloudflare)" if error.headers.get("cf-mitigated") == "challenge" else ""
        return f"HTTP {error.code}{challenge}"
    if isinstance(error, URLError):
        return str(error.reason)
    return str(error)


def check_source(identifier, url):
    if identifier == "pd-program":
        return source_digest(url, "#content .body-text", "#content h1"), "intervista originale"
    if identifier == "coalition-program":
        try:
            return source_digest(url, "#content .text-content", "#content h2"), "comunicato ufficiale"
        except SOURCE_ERRORS as article_error:
            try:
                return coalition_feed_digest(url), "stesso comunicato nel feed RSS ufficiale"
            except SOURCE_ERRORS as feed_error:
                raise ValueError(f"comunicato: {describe_failure(article_error)}; RSS: {describe_failure(feed_error)}") from feed_error
    return source_digest(url), None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--record", action="store_true", help="Record checks in the authorized Supabase environment.")
    parser.add_argument("--source", action="append", choices=[identifier for identifier, *_ in TARGETS],
                        help="Check only the specified source. Repeat to select more than one.")
    parser.add_argument("--require-available", action="store_true", help="Exit with an error when a source is unavailable.")
    args = parser.parse_args()
    unavailable = False
    for identifier, label, url in TARGETS:
        if args.source and identifier not in args.source:
            continue
        digest, failure, channel = None, None, None
        try:
            digest, channel = check_source(identifier, url)
        except SOURCE_ERRORS as error:
            failure = f"Fonte non raggiungibile o risposta non valida: {describe_failure(error)}."
        unavailable |= failure is not None
        if args.record:
            rpc("report_program_source", {
                "p_id": identifier, "p_label": label, "p_url": url,
                "p_digest": digest, "p_failure": failure,
            })
        channel_note = f" · {channel}" if channel else ""
        print(f"{identifier}: {digest or failure}{channel_note}", flush=True)
    if args.require_available and unavailable:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
