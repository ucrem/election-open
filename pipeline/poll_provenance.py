"""Check the evidence shipped alongside the unchanged V1 poll schema."""

from datetime import timedelta
import re
from urllib.parse import urlsplit

from pipeline.data_quality import iso_date


def verify_poll_provenance(report, rectifications, metadata, history, current):
    archive = {row["documentId"]: row for row in history["polls"] + current["polls"]}
    corrections = rectifications["corrections"]
    facts = metadata["polls"]
    seen = set()
    for entry in corrections:
        key = (entry["documentId"], entry["field"])
        poll = archive.get(entry["documentId"])
        first = iso_date(entry["previousValue"])
        last = iso_date(entry["value"])
        source = entry["source"]
        impact = entry["impact"]
        report.require(
            key not in seen and entry["field"] == "fieldworkEnd"
            and poll is not None and poll["fieldworkEnd"] == entry["value"]
            and poll["fieldworkStart"] == entry["previousValue"]
            and source["documentId"] == entry["documentId"] and first < last
            and urlsplit(source["url"]).scheme == "https"
            and bool(re.fullmatch(r"[a-f0-9]{64}", source["pdfSha256"]))
            and bool(source["locator"]) and bool(entry["reason"])
            and iso_date(impact["previousLastEligibleDate"]) == first + timedelta(days=20)
            and iso_date(impact["correctedLastEligibleDate"]) == last + timedelta(days=20),
            "poll-rectification", str(key), "Inconsistent verified date, source, impact or dataset value",
        )
        seen.add(key)
    seen = set()
    for fact in facts:
        key = fact["documentId"] if fact["documentId"] is not None else (fact["sourceSeries"], fact["sourceUrl"])
        poll = archive.get(fact["documentId"])
        question = fact["question"]
        report.require(
            key not in seen and urlsplit(fact["sourceUrl"]).scheme == "https"
            and iso_date(fact["validFrom"]) <= iso_date(fact["validThrough"])
            and (question["effectiveSampleSize"] is None
                 or 0 < question["effectiveSampleSize"] <= question["declaredSampleSize"])
            and (fact["documentId"] is None or (
                poll is not None and question["declaredSampleSize"] == poll["sampleSize"]
                and question["type"] == poll["questionType"]
                and fact["validThrough"] == poll["fieldworkEnd"])),
            "poll-metadata", str(key), "Invalid question evidence or facts diverge from the archived poll",
        )
        seen.add(key)
    report.counts["Verified poll date corrections"] = len(corrections)
    report.counts["Poll source metadata records"] = len(facts)
