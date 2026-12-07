"""Run approved PDF extraction jobs against the local Supabase queue."""

import argparse
import json
import subprocess
import sys
from time import sleep
from uuid import uuid4

from pipeline.poll_database import rpc


def build_entry(deposit, extracted):
    source = {
        "documentId": deposit["documentId"],
        "pdfSha256": deposit["pdfSha256"],
        "dataVersion": str(uuid4()),
        "origin": "pdf",
        "question": extracted["question"],
    }
    if extracted["sourcePage"] is not None:
        source["sourcePage"] = extracted["sourcePage"]

    if extracted["status"] == "incomplete":
        return {**source, "status": "incomplete", "note": extracted["note"], "results": extracted["results"]}
    if extracted["status"] == "scenarios":
        return {**source, "status": "scenarios", "note": extracted["note"], "scenarios": extracted["scenarios"]}

    poll = extracted["poll"]
    if deposit.get("publishedAt") and deposit["publishedAt"] != poll["publishedAt"]:
        return {
            **source, "status": "incomplete",
            "note": "La data estratta non coincide con quella del deposito. Controlla il PDF.",
            "results": poll["results"],
        }

    return {
        **source,
        "status": "ready",
        "averagePolicy": extracted["averagePolicy"],
        **({"note": extracted["note"]} if extracted["note"] else {}),
        "poll": {
            **poll,
            "documentId": deposit["documentId"],
            "pdfSha256": deposit["pdfSha256"],
            "title": deposit["title"],
            "pollster": deposit["pollster"],
            "commissioner": deposit["commissioner"],
            "questionType": "party-vote",
        },
    }


def run_job(job):
    deposit = job["deposit"]
    document_id = deposit["documentId"]
    request = {
        "p_document_id": document_id,
        "p_pdf_digest": deposit["pdfSha256"],
        "p_lease_token": job["leaseToken"],
    }
    print(f"Extracting poll PDF #{document_id}", flush=True)
    try:
        process = subprocess.run(
            [sys.executable, "-m", "pipeline.extract_poll_pdf", deposit["pdfSha256"]],
            capture_output=True, check=True, timeout=25,
        )
        entry = build_entry(deposit, json.loads(process.stdout))
        if rpc("finish_admin_poll_extraction", {**request, "p_entry": entry}):
            print(f"Finished poll PDF #{document_id}: {entry['status']}", flush=True)
        else:
            print(f"Discarded obsolete job for poll PDF #{document_id}", flush=True)
    except (ValueError, KeyError, OSError, RuntimeError, subprocess.SubprocessError) as error:
        print(f"Extraction failed for PDF #{document_id}: {type(error).__name__}", file=sys.stderr, flush=True)
        rpc("finish_admin_poll_extraction", {**request, "p_entry": None})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--once", action="store_true", help="Process at most one available job.")
    parser.add_argument("--drain", action="store_true", help="Process queued jobs and stop when the queue is empty.")
    args = parser.parse_args()
    print("Local poll extraction worker started.", flush=True)
    while True:
        try:
            job = rpc("claim_admin_poll_extraction")
            if job:
                run_job(job)
            if args.once or (args.drain and not job):
                return
            if not job:
                sleep(2)
        except (OSError, RuntimeError) as error:
            if args.once or args.drain:
                raise
            print(f"Local poll queue unavailable: {type(error).__name__}", file=sys.stderr, flush=True)
            sleep(5)


if __name__ == "__main__":
    main()
