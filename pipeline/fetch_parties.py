"""Refresh the names of parties listed in Part One of Italy's national register."""

import argparse
from datetime import UTC, date, datetime
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import sys
from tempfile import NamedTemporaryFile
from unicodedata import normalize
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
SOURCE = "https://www.parlamento.it/1063"
OUTPUT = ROOT / "public/data/v1/it/party-register.json"
MAX_BYTES = 2_000_000
REGISTRATION = re.compile(r"\b(\d{1,4})\s*/\s*IR\b", re.IGNORECASE)
REMOVAL = re.compile(r"\bcancellazione\s+dal\s+registro\b", re.IGNORECASE)
PARTY_76_NAME = "Partito Popolare del Nord - Autonomia e Libertà"
PARTY_76_SOURCE = "https://www.gazzettaufficiale.it/eli/id/2025/07/23/25A03938/SG"


def parliament_link(href):
    parts = urlsplit(urljoin(SOURCE, href))
    if parts.scheme not in ("https", "http") or parts.netloc != "www.parlamento.it":
        raise ValueError(f"Unexpected Parliament link: {href!r}")
    return parts._replace(scheme="https").geturl()


def read_register(content, retrieved_on):
    soup = BeautifulSoup(content.decode("utf-8"), "html.parser")
    tables = soup.select("#delibere_iscrizioni table.lista_delibere_partiti_table")
    if len(tables) != 1:
        raise ValueError("The Part One registration table could not be identified")

    named_rows = {}
    unnamed_rows = []
    for row in tables[0].select("tr[id]"):
        decision = row.select_one("td.delibera_linkata_kb")
        cell = row.select_one("td.partito_statuto_gazzetta")
        if decision is None or cell is None:
            raise ValueError(f"Unrecognized register row: {row['id']}")
        match = REGISTRATION.search(decision.get_text(" ", strip=True))
        title = cell.select_one("span.partito")
        if match is None or title is None:
            raise ValueError(f"Missing registration fields in {row['id']}")

        number = int(match.group(1))
        name = " ".join(title.get_text(" ", strip=True).split())
        statute = next((link for link in cell.select("a[href]") if link.get_text(strip=True) == "(statuto)"), None)
        if statute is None or not statute["href"]:
            raise ValueError(f"Missing statute link in {row['id']}")
        party = {
            "id": f"it-ir-{number:02}",
            "name": name,
            "statuteUrl": parliament_link(statute["href"]),
        }
        removed = bool(REMOVAL.search(cell.get_text(" ", strip=True)))
        if not name and number == 76 and "000/001/363/" in statute["href"]:
            party.update(name=PARTY_76_NAME, nameSourceUrl=PARTY_76_SOURCE)
        elif not name:
            unnamed_rows.append((number, row["id"]))
            continue
        if number in named_rows:
            raise ValueError(f"Duplicate named registration {number}/IR")
        named_rows[number] = (party, removed)

    for number, row_id in unnamed_rows:
        if number != 74 or row_id != "lista_delibere_partiti_li_1357" or number not in named_rows:
            raise ValueError(f"Unnamed registration requires source review: {row_id}")
    parties = [party for party, removed in named_rows.values() if not removed]
    if not parties:
        raise ValueError("The registry returned no usable parties")

    return {
        "schemaVersion": 1,
        "country": "IT",
        "source": {
            "url": SOURCE,
            "section": "I",
            "retrievedOn": retrieved_on.isoformat(),
            "sha256": sha256(content).hexdigest(),
            "excludedRemovals": len(named_rows) - len(parties),
        },
        "parties": sorted(parties, key=lambda party: normalize("NFKD", party["name"]).casefold().lstrip("+ ")),
    }


def download():
    request = Request(SOURCE, headers={"User-Agent": "ElectionOpen/0.1 (public register snapshot)"})
    with urlopen(request, timeout=30) as response:
        if response.headers.get_content_type() != "text/html":
            raise ValueError("The register did not return an HTML page")
        content = response.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise ValueError("The register exceeds the expected size")
    return content


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--html", type=Path, help="Reuse a previously downloaded copy")
    parser.add_argument("--retrieved-on", type=date.fromisoformat, default=datetime.now(UTC).date())
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    try:
        content = args.html.read_bytes() if args.html else download()
        data = read_register(content, args.retrieved_on)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        with NamedTemporaryFile(dir=args.output.parent, delete=False) as handle:
            temporary = Path(handle.name)
            try:
                handle.write((json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode())
                handle.close()
                os.replace(temporary, args.output)
            finally:
                temporary.unlink(missing_ok=True)
        print(f"{len(data['parties'])} parties written to {args.output}")
    except (OSError, ValueError) as error:
        print(error, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
