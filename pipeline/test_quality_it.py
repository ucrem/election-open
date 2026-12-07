from copy import deepcopy
from datetime import date, timedelta
import json

from pipeline.build_municipal_projection import DATA
from pipeline.data_quality import QualityReport
from pipeline.quality_it import audit, verify_polls, verify_projection


def load(name):
    return json.loads((DATA / f"{name}.json").read_bytes())


def snapshot_date():
    return max(date.fromisoformat(load(name)["retrievedOn"]) for name in ("national-polls", "national-polls-history"))


def test_published_snapshot_reconciles():
    report = audit(DATA, snapshot_date())
    assert report.valid, report.to_markdown()
    assert report.counts["Projected municipalities"] > 0


def test_same_deposit_conflicts_and_equivalent_new_ids_are_blocked():
    snapshot = load("national-polls")
    original = snapshot["polls"][0]
    corrected = {**original, "title": "Changed deposit"}
    republished = {**original, "documentId": 99999, "pdfSha256": "0" * 64}
    archive = {**snapshot, "polls": [corrected, republished]}
    registry = {row["id"] for row in load("party-register")["parties"]}
    report = QualityReport(snapshot_date())
    verify_polls(report, [snapshot, archive], registry)
    assert not report.valid
    assert {row["code"] for row in report.findings} >= {"deposit-conflict", "duplicate-wave"}


def test_invalid_sample_and_ballot_are_blocked():
    snapshot = load("national-polls")
    snapshot["polls"][0]["sampleSize"] = 0
    snapshot["polls"][0]["results"][0]["share"] = 101
    registry = {row["id"] for row in load("party-register")["parties"]}
    report = QualityReport(snapshot_date())
    verify_polls(report, [snapshot], registry)
    assert not report.valid
    assert {row["code"] for row in report.findings} >= {"poll-sample", "party-ballot-total"}


def test_shift_between_valid_shares_still_breaks_weighted_rollup():
    summary = load("municipal-projection-summary")
    region = deepcopy(summary["regions"]["1"]["projected"])
    region["shares"][0] += 1
    region["shares"][1] -= 1
    region["share"] = region["shares"][0]
    summary["regions"]["1"]["projected"] = region
    report = QualityReport(snapshot_date())
    verify_projection(
        report, summary, load("municipal-projection"), load("camera-2022-territorial"),
        load("boundaries-2026"), load("national-polls"),
    )
    assert not report.valid
    assert "territorial-national-mismatch" in {row["code"] for row in report.findings}


def test_failed_source_is_a_warning_on_an_intact_snapshot():
    report = audit(DATA, snapshot_date() + timedelta(days=14), source_status="failure")
    assert report.valid
    assert {row["code"] for row in report.findings} >= {"source-unavailable", "stale-national-polls"}


def test_automatic_refresh_rejects_lost_published_deposits(tmp_path):
    previous = load("national-polls")
    previous["polls"].append({**previous["polls"][0], "documentId": 99999})
    path = tmp_path / "previous.json"
    path.write_text(json.dumps(previous), encoding="utf-8")
    report = audit(DATA, snapshot_date(), previous=path)
    assert not report.valid
    assert "published-deposit-loss" in {row["code"] for row in report.findings}
