"""Describe source coverage, editorial review and the publication decision separately."""

import json
from pathlib import Path
from urllib.error import HTTPError, URLError


def acquisition_issue(source, error, *, stage=None):
    if isinstance(error, HTTPError):
        detail = f"HTTP {error.code}"
        if stage is None and error.code in {401, 403, 404, 408, 429, 500, 502, 503, 504}:
            stage = "unreachable"
        if 300 <= error.code < 400:
            detail += " · reindirizzamento non consentito o circolare"
    elif isinstance(error, TimeoutError) or (
        isinstance(error, URLError) and isinstance(error.reason, TimeoutError)
    ):
        detail = "Tempo di risposta superato"
        stage = stage or "unreachable"
    elif isinstance(error, OSError):
        detail = "Connessione o lettura interrotta"
        stage = stage or "unreachable"
    else:
        detail = str(error)[:250] or type(error).__name__
        stage = stage or "parsing"
    return {"source": source, "stage": stage or "acquisition", "detail": detail}


def acquisition_summary(*, complete, errors=0, new=0, review=0, valid=True, publish=False,
                        already=None, discarded=None, recovered=None, issues=None, sources=None):
    return {
        "acquisition": "complete" if complete else "partial",
        "temporaryErrors": errors,
        "newWaves": new,
        "newWavesStatus": "unknown" if new is None else "found" if new else "none" if complete else "unknown",
        "requiresReview": review,
        "validation": "passed" if valid else "failed",
        "publication": "eligible" if complete and valid and publish else "blocked",
        **({"alreadyPresent": already} if already is not None else {}),
        **({"discarded": discarded} if discarded is not None else {}),
        **({"updated": recovered} if recovered is not None else {}),
        **({"issues": issues} if issues is not None else {}),
        **({"sources": sources} if sources is not None else {}),
    }


def write_acquisition_status(path, **facts):
    if path:
        target = Path(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(acquisition_summary(**facts), indent=2) + "\n", encoding="utf-8")
