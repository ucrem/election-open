from copy import deepcopy
import json

from pipeline.build_camera_2022 import DATA
from pipeline.poll_identity import edition_sha256, new_editions


def original_poll():
    return json.loads((DATA / "national-polls.json").read_bytes())["polls"][0]


def test_existing_deposit_with_a_regenerated_pdf_is_unchanged(capsys):
    original = original_poll()
    candidate = {**original, "pdfSha256": "f" * 64, "results": list(reversed(original["results"]))}
    assert edition_sha256(original) == edition_sha256(candidate)
    assert list(new_editions([original], [candidate])) == []
    assert capsys.readouterr().out == ""


def test_correction_keeps_previous_edition_for_review(capsys):
    original = original_poll()
    candidate = deepcopy(original)
    candidate["results"][0]["share"] += 0.1
    assert edition_sha256(original) != edition_sha256(candidate)
    assert list(new_editions([original], [candidate])) == []
    assert "content of an existing deposit changed" in capsys.readouterr().out


def test_same_ballot_republished_under_a_second_commissioner_is_withheld(capsys):
    original = original_poll()
    candidate = {**original, "documentId": 99999, "commissioner": "Second publisher"}
    assert list(new_editions([original], [candidate])) == []
    assert f"revision of deposit {original['documentId']}" in capsys.readouterr().out


def test_distinct_wave_keeps_its_own_deposit():
    original = original_poll()
    candidate = {**original, "documentId": 99999, "fieldworkEnd": "2026-11-18"}
    assert list(new_editions([original], [candidate])) == [candidate]
