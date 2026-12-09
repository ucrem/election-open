"""Compare archive entries by survey content and retain disputed editions for review."""

import json
from hashlib import sha256

from pipeline.build_camera_2022 import ROOT, normalize

POLLSTER_ALIASES = json.loads((ROOT / "data" / "it" / "pollster-aliases.json").read_bytes())
ELECTORAL_LISTS = json.loads((ROOT / "data" / "it" / "electoral-lists.json").read_bytes())


def pollster_key(name):
    normalized = normalize(name)
    return POLLSTER_ALIASES.get(normalized, normalized)


def electoral_list_id(normalized_label, fieldwork_end=None):
    return next((
        list_id for list_id, definition in ELECTORAL_LISTS.items()
        if normalized_label in definition["aliases"]
        and (fieldwork_end is None or (
            definition["validFrom"] <= fieldwork_end <= definition.get("validThrough", "9999-12-31")
        ))
    ), None)


def option_key(row, fieldwork_end):
    label = normalize(row["label"])
    return row.get("partyId") or electoral_list_id(label, fieldwork_end) or label


def wave_key(poll):
    return (
        pollster_key(poll["pollster"]),
        poll["fieldworkStart"],
        poll["fieldworkEnd"],
        poll["questionType"],
    )


def party_ballot(poll):
    return sorted((option_key(row, poll["fieldworkEnd"]), row["share"]) for row in poll["results"])


def edition_content(poll):
    coalition = (poll.get("coalitionBallot") or {}).get("results", [])
    return {
        "wave": wave_key(poll),
        "commissioner": normalize(poll["commissioner"]),
        "publishedAt": poll["publishedAt"],
        "sampleSize": poll["sampleSize"],
        "mode": sorted({normalize(mode) for mode in poll["mode"].split("/")}),
        "nonExpressedShare": poll["nonExpressedShare"],
        "nonExpressedBase": poll.get("nonExpressedBase"),
        "partyBallot": party_ballot(poll),
        "coalitionBallot": sorted((row["id"], row["share"]) for row in coalition),
    }


def edition_sha256(poll):
    encoded = json.dumps(edition_content(poll), ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return sha256(encoded.encode("utf-8")).hexdigest()


def record_conflict(findings, original, candidate, reason, changed):
    print(f"Deposit {candidate['documentId']}: needs review ({reason})")
    if findings is not None:
        findings.append({
            "knownDocumentId": original["documentId"],
            "candidateDocumentId": candidate["documentId"],
            "knownPdfSha256": original["pdfSha256"],
            "candidatePdfSha256": candidate["pdfSha256"],
            "knownEditionSha256": edition_sha256(original),
            "candidateEditionSha256": edition_sha256(candidate),
            "fieldsChanged": changed,
            "reason": reason,
        })


def new_editions(known, candidates, findings=None):
    by_id = {poll["documentId"]: poll for poll in known}
    by_wave = {}
    for poll in known:
        by_wave.setdefault(wave_key(poll), []).append(poll)
    for poll in candidates:
        document = poll["documentId"]
        if original := by_id.get(document):
            old, new = edition_content(original), edition_content(poll)
            changed = [key for key, value in old.items() if new[key] != value]
            if changed:
                record_conflict(findings, original, poll, "content of an existing deposit changed", changed)
            continue
        wave = wave_key(poll)
        same_wave = by_wave.get(wave, [])
        conflicting = next((
            old for old in same_wave
            if party_ballot(old) == party_ballot(poll)
            or normalize(old["commissioner"]) == normalize(poll["commissioner"])
        ), None)
        if conflicting:
            old, new = edition_content(conflicting), edition_content(poll)
            changed = [key for key, value in old.items() if new[key] != value]
            record_conflict(
                findings, conflicting, poll,
                f"possible copy or revision of deposit {conflicting['documentId']}", changed,
            )
            continue
        by_wave.setdefault(wave, []).append(poll)
        by_id[document] = poll
        yield poll
