"""Configured public series and their spellings in the official archive."""

import json
import re
from pathlib import Path
from unicodedata import normalize as unicode_normalize


CATALOG = json.loads((Path(__file__).resolve().parents[1] / "data/it/poll-source-catalog.json").read_bytes())
CHANNELS = {item["id"]: item for item in CATALOG["channels"]}
SERIES = {item["id"]: item for item in CATALOG["series"]}


def archive_key(text):
    return re.sub(r"[^A-Z0-9]", "", unicode_normalize("NFKD", text.upper()))


def archive_series(author, commissioner, medium):
    candidates = [
        series_id for series_id, series in SERIES.items()
        if re.fullmatch(series["author"], archive_key(author))
        and re.fullmatch(series["commissioner"], archive_key(commissioner))
        and (not series.get("media") or re.search(series["media"], archive_key(medium)))
    ]
    return candidates[0] if len(candidates) == 1 else None


def monitored_author(author):
    key = archive_key(author)
    return any(re.fullmatch(series["author"], key) for series in SERIES.values())
