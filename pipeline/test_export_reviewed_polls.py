import json

import pytest

from pipeline.export_reviewed_polls import export_reviewed_polls
from pipeline.fetch_polls import SNAPSHOT


def reviewed_poll(document, policy):
    example = json.loads(SNAPSHOT.read_bytes())["polls"][-1]
    poll = {
        **example, "documentId": document, "pollster": f"Test pollster {document}",
        "pdfSha256": f"{document:064x}",
    }
    identity = {key: poll[key] for key in ("documentId", "pdfSha256")}
    return (
        {**identity, "status": "ready", "averagePolicy": policy, "poll": poll},
        {**identity, "decision": "approved"},
    )


def test_exports_only_archived_approved_surveys_and_retains_average_policy():
    entries, decisions = zip(
        reviewed_poll(1, "eligible"), reviewed_poll(2, "excluded"),
        reviewed_poll(3, "requires-review"), reviewed_poll(4, "eligible"),
    )
    workspace = {
        "archivedDocumentIds": [1, 2, 4], "decisions": decisions[:3], "extractions": entries,
    }
    current = {"polls": [], "retrievedOn": "2026-01-01"}
    history = {"polls": [], "retrievedOn": "2026-01-01"}

    eligible, archive_only = export_reviewed_polls(workspace, current, history)

    assert [poll["documentId"] for poll in eligible] == [1]
    assert [poll["averagePolicy"] for poll in archive_only] == ["excluded"]
    assert current["polls"] == eligible and history["polls"] == archive_only
    assert export_reviewed_polls(workspace, current, history) == ([], [])


def test_different_deposits_with_the_same_pdf_fail_before_writing_snapshots():
    entry, decision = reviewed_poll(1, "eligible")
    existing = {**entry["poll"], "documentId": 2}
    current = {"polls": [existing], "retrievedOn": "2026-01-01"}
    history = {"polls": [], "retrievedOn": "2026-01-01"}
    workspace = {"archivedDocumentIds": [1], "decisions": [decision], "extractions": [entry]}

    with pytest.raises(ValueError, match="same PDF"):
        export_reviewed_polls(workspace, current, history)

    assert current["polls"] == [existing] and history["polls"] == []
