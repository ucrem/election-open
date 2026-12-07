"""Copy approved, archived local surveys into the public static snapshots."""

import json

from pipeline.fetch_polls import HISTORY, SNAPSHOT, write_review_file
from pipeline.poll_database import rpc
from pipeline.poll_identity import edition_content, new_editions


def export_reviewed_polls(workspace, current, history):
    archived = set(workspace["archivedDocumentIds"])
    approved = {
        (entry["documentId"], entry["pdfSha256"])
        for entry in workspace["decisions"] if entry["decision"] == "approved"
    }
    known = {poll["documentId"]: poll for poll in current["polls"] + history["polls"]}
    candidates = {}
    for extraction in workspace["extractions"]:
        document_id = extraction["documentId"]
        if document_id not in archived or extraction["status"] != "ready":
            continue
        digest = extraction["pdfSha256"]
        if (document_id, digest) not in approved:
            continue
        policy = extraction["averagePolicy"]
        if policy not in {"eligible", "requires-review", "excluded"}:
            raise ValueError(f"Unknown average policy for deposit {document_id}")
        poll = extraction["poll"]
        if poll["documentId"] != document_id or poll["pdfSha256"] != digest:
            raise ValueError(f"Reviewed PDF and survey do not match for deposit {document_id}")
        if document_id in candidates:
            raise ValueError(f"More than one reviewed version for deposit {document_id}")
        candidates[document_id] = {**poll, "averagePolicy": policy}

    pending = []
    known_digests = {poll["pdfSha256"]: document for document, poll in known.items()}
    for document_id, poll in candidates.items():
        if existing := known.get(document_id):
            if (existing["pdfSha256"] != poll["pdfSha256"]
                    or edition_content(existing) != edition_content(poll)
                    or existing.get("averagePolicy", "eligible") != poll["averagePolicy"]):
                raise ValueError(f"Reviewed deposit {document_id} conflicts with its published version")
            continue
        digest = poll["pdfSha256"]
        if digest in known_digests:
            raise ValueError(f"Deposits {document_id} and {known_digests[digest]} refer to the same PDF")
        known_digests[digest] = document_id
        pending.append(poll)

    conflicts = []
    additions = list(new_editions(known.values(), pending, conflicts))
    if conflicts:
        raise ValueError("Resolve duplicate or conflicting deposits before exporting")
    eligible = [poll for poll in additions if poll["averagePolicy"] == "eligible"]
    archive_only = [poll for poll in additions if poll["averagePolicy"] != "eligible"]
    for snapshot, rows in ((current, eligible), (history, archive_only)):
        if rows:
            snapshot["polls"] = sorted(
                [*snapshot["polls"], *rows], key=lambda poll: (poll["publishedAt"], poll["documentId"]),
            )
            snapshot["retrievedOn"] = max(snapshot["retrievedOn"], *(poll["publishedAt"] for poll in rows))
    return eligible, archive_only


def main():
    current = json.loads(SNAPSHOT.read_bytes())
    history = json.loads(HISTORY.read_bytes())
    eligible, archive_only = export_reviewed_polls(rpc("admin_poll_workspace"), current, history)
    for path, snapshot, added in ((SNAPSHOT, current, eligible), (HISTORY, history, archive_only)):
        if added:
            write_review_file(path, (json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
    print(f"Exported {len(eligible)} eligible surveys and {len(archive_only)} archive-only surveys.")


if __name__ == "__main__":
    main()
