"""Describe source coverage, editorial review and the publication decision separately."""

import json
from pathlib import Path


def acquisition_summary(*, complete, errors=0, new=0, review=0, valid=True, publish=False):
    return {
        "acquisition": "complete" if complete else "partial",
        "temporaryErrors": errors,
        "newWaves": new,
        "newWavesStatus": "unknown" if new is None else "found" if new else "none" if complete else "unknown",
        "requiresReview": review,
        "validation": "passed" if valid else "failed",
        "publication": "eligible" if complete and valid and publish else "blocked",
    }


def write_acquisition_status(path, **facts):
    if path:
        target = Path(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(acquisition_summary(**facts), indent=2) + "\n", encoding="utf-8")
