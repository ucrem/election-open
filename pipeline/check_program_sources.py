"""Check public program sources and flag changes for editorial review."""

import argparse
from hashlib import sha256
import json
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from bs4 import BeautifulSoup

from pipeline.poll_database import rpc

TARGETS = (
    ("viminale-programs", "Ministero dell’Interno · Elezioni trasparenti", "https://dait.interno.gov.it/elezioni/trasparenza"),
    ("fdi-program", "Fratelli d’Italia · accordo quadro", "https://www.fratelli-italia.it/programmacentrodestra/"),
    ("forza-italia-program", "Forza Italia · iniziative programmatiche", "https://forzaitalia.it/forza-italia-forza-di-governo/"),
    ("lega-program", "Lega · priorità per la manovra", "https://legaonline.it/la-settimana-leghista-37/"),
    ("pd-program", "Partito Democratico · priorità programmatiche", "https://partitodemocratico.it/elly-schlein-programma-primarie-governo-sanita-salari/"),
    ("m5s-program", "Movimento 5 Stelle · NOVA", "https://www.movimento5stelle.eu/nova2026/"),
    ("avs-program", "Alleanza Verdi e Sinistra · Decidiamo", "https://decidiamo.com/assemblies/conferencia-avs"),
    ("futuro-program", "Futuro Nazionale · base programmatica", "https://futuronazionale.it/wp-content/uploads/2026/09/GIUSTIFICATO_SLOT-1-e-2_Base-Programmatica-di-Futuro-Nazionale-24-agosto-2026.pdf"),
    ("azione-program", "Azione · Il Centro", "https://www.azione.it/diversi-da-loro/"),
    ("coalition-program", "+Europa · tavolo programmatico", "https://www.piueuropa.eu/centrosinistra_avviato_il_tavolo_per_il_programma_comune_obiettivo_concludere_entro_novembre"),
    ("government-program", "Presidenza del Consiglio · attuazione del programma", "https://www.programmagoverno.gov.it/it/banche-dati/"),
    ("budget-2027", "Camera · iter del bilancio 2027", "https://www.camera.it/leg19/126?idDocumento=3174-bis&leg=19&tab=1"),
)
MAX_BYTES = 8 * 1024 * 1024


def source_digest(url):
    request = Request(url, headers={"User-Agent": "ElectionOpen public source verification"})
    with urlopen(request, timeout=16) as response:
        if response.headers.get("cf-mitigated") == "challenge":
            raise ValueError("pagina di verifica Cloudflare")
        body = response.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise ValueError("Source exceeds the response limit")
        kind = response.headers.get_content_type()
    if kind in {"text/html", "application/xhtml+xml"}:
        soup = BeautifulSoup(body, "html.parser")
        for element in soup.find_all(["script", "style", "noscript", "nav", "footer", "form"]):
            element.decompose()
        content = soup.select_one("main") or soup.select_one("article") or soup.body
        if not content:
            raise ValueError("Source has no normal page content")
        text = " ".join(content.stripped_strings)
        if len(text) < 70:
            raise ValueError("Source returned an incomplete page")
        links = [anchor["href"] for anchor in content.select("a[href]") if not anchor["href"].startswith("#")]
        body = json.dumps([text, links], ensure_ascii=False).encode()
    if not body:
        raise ValueError("Empty source response")
    return sha256(body).hexdigest()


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
        digest, failure = None, None
        try:
            digest = source_digest(url)
        except HTTPError as error:
            challenge = " (pagina di verifica Cloudflare)" if error.headers.get("cf-mitigated") == "challenge" else ""
            failure = f"Fonte non raggiungibile: HTTP {error.code}{challenge}."
        except (URLError, OSError, ValueError) as error:
            failure = f"Fonte non raggiungibile o risposta non valida: {error}."
        unavailable |= failure is not None
        if args.record:
            rpc("report_program_source", {
                "p_id": identifier, "p_label": label, "p_url": url,
                "p_digest": digest, "p_failure": failure,
            })
        print(f"{identifier}: {digest or failure}", flush=True)
    if args.require_available and unavailable:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
