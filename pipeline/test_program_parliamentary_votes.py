import copy
import csv
import json

import pytest

from pipeline import program_parliamentary_votes as pipeline
from pipeline.program_parliamentary_votes import CONFIRMED, INDEX, OUTPUT, merge_confirmed


def test_official_readings_and_fiducia_are_present_without_disclosing_secret_ballots():
    records = json.loads(OUTPUT.read_bytes())["records"]
    histories = [records["1920260180"], records["1920250080"]]
    assert [[event["session"] for event in history] for history in histories] == [
        [691, 454, 721, 721, 722, 723], [487, 312],
    ]
    assert [[event["reading"] for event in history] for history in histories] == [
        [1, 2, 3, 3, 3, 3], [1, 2],
    ]
    assert histories[0][1]["totals"] == {"for": 113, "against": 71, "abstained": 2}
    senate_final = histories[0][1]
    assert {position: len(names) for position, names in senate_final["individualVotes"].items()} == senate_final["totals"]
    assert {
        position: sum(group[position] for group in senate_final["groups"])
        for position in senate_final["totals"]
    } == senate_final["totals"]
    assert histories[1][1]["stage"] == "confidence"
    assert histories[1][1]["totals"] == {"for": 109, "against": 69, "abstained": 1}
    assert histories[1][1]["source"] == "https://dati.senato.it/votazione/19-312-1.html"
    assert sum(len(voters) for voters in histories[1][1]["individualVotes"].values()) == 179
    secret_finals = [event for event in histories[0] if event["chamber"] == "chamber" and event["stage"] == "final"]
    assert len(secret_finals) == 2
    for event in secret_finals:
        assert event["scrutiny"] == "secret"
        assert not {"groups", "individualVotes"} & event.keys()
    confidence = [event for event in histories[0] if event["stage"] == "confidence"]
    assert [event["article"] for event in confidence] == [1, 2, 3]
    assert [event["totals"] for event in confidence] == [
        {"for": 226, "against": 147, "abstained": 3},
        {"for": 227, "against": 149, "abstained": 3},
        {"for": 228, "against": 144, "abstained": 3},
    ]
    for event in confidence:
        assert event["scrutiny"] == "nominal"
        assert {position: len(names) for position, names in event["individualVotes"].items()} == event["totals"]


def test_secret_confirmation_rejects_personal_attributions():
    index = json.loads(INDEX.read_bytes())
    confirmation = json.loads(CONFIRMED.read_bytes())["1920260180"][0]
    with pytest.raises(ValueError, match="secret vote"):
        merge_confirmed(index, {}, [], {"1920260180": [{**confirmation, "names": {"for": []}}]})


def test_senate_import_does_not_assign_current_group_labels(monkeypatch):
    votes = {
        "parlementaires": [{"id": "p", "prenom": "A", "nom": "B"}],
        "groupes": [{"id": "modern", "sigle": "current"}],
        "votes": [{"scrutin_id": "v", "parlementaire_id": "p", "position": "pour", "groupe_id": "modern"}],
    }
    monkeypatch.setattr(pipeline, "read_csv", lambda name, cache: votes[name])
    senate = {"chamber": "senate", "totals": {"for": 1}}
    pipeline.add_nominal_votes({"v": senate}, None, {"v": {"nominatif_incomplet": "f"}})
    assert senate["individualVotes"]["for"] == [0]
    assert "groups" not in senate


def test_senate_groups_use_the_dated_confirmation_or_stay_absent(monkeypatch, tmp_path):
    source = "https://dati.senato.it/votazione/19-11-8.html"
    vote = {
        "chamber": "senate", "stage": "reading", "act": "A.S. 93", "date": "2022-11-24",
        "totals": {"for": 1, "against": 0, "abstained": 0},
        "individualVotes": {"for": [0]},
        "groups": [{"name": "current", "for": 1, "against": 0, "abstained": 0}],
    }
    first = copy.deepcopy(vote)
    other = {**copy.deepcopy(vote), "date": "2023-01-02"}
    official = [{"name": "official-at-the-time", "for": 1, "against": 0, "abstained": 0}]
    path = tmp_path / "groups.json"
    evidence = {
        "lawId": "1", "stage": "reading", "act": vote["act"], "date": vote["date"],
        "source": source, "groups": official,
    }
    path.write_text(json.dumps([evidence]))
    monkeypatch.setattr(pipeline, "SENATE_GROUPS", path)
    pipeline.apply_senate_groups({1: [first, other]})
    assert first["groups"] == official
    assert "groups" not in other
    path.write_text(json.dumps([evidence, evidence]))
    with pytest.raises(ValueError, match="repeated official Senate"):
        pipeline.apply_senate_groups({1: [first, other]})


def test_five_official_readings_enrich_existing_events():
    records = json.loads(OUTPUT.read_bytes())["records"]
    expected = {"19-11-8": 139, "19-35-17": 143, "19-86-37": 130, "19-86-8": 140, "19-108-1": 149}
    indexed = {
        event["source"].rsplit("/", 1)[-1].removesuffix(".html"): event
        for items in records.values() for event in items
        if event["chamber"] == "senate" and event["stage"] == "reading"
        and event["source"].startswith("https://dati.senato.it/votazione/")
    }
    for reference, total in expected.items():
        event = indexed[reference]
        assert sum(event["totals"].values()) == total
        assert sum(len(voters) for voters in event["individualVotes"].values()) == total
        assert sum(sum(row[position] for position in event["totals"]) for row in event["groups"]) == total


def test_documented_binding_updates_an_imported_reading_without_duplicate():
    index = json.loads(INDEX.read_bytes())
    confirmed = next(v for v in json.loads(CONFIRMED.read_bytes())["1920220197"]
                     if v.get("eventId") == "it-xix-camera:27:118")
    imported = {key: value for key, value in confirmed.items() if key not in {"eventId", "names"}}
    records = {1920220197: [{**imported, "stage": "final"}]}
    merge_confirmed(index, records, [], {"1920220197": [confirmed]})
    vote, = records[1920220197]
    assert vote["stage"] == "reading" and vote["eventId"] == "it-xix-camera:27:118"
    assert {position: len(voters) for position, voters in vote["individualVotes"].items()} == vote["totals"]


def test_senate_vote_modes_keep_one_event_and_never_infer_individual_ballots():
    records = json.loads(OUTPUT.read_bytes())["records"]
    confidence, = [event for event in records["1920240056"] if event["act"] == "A.S. 1110"]
    assert confidence["stage"] == "confidence" and confidence["scrutiny"] == "nominal"
    assert confidence["totals"] == {"for": 95, "against": 68, "abstained": 1}
    raised_hands, = [event for event in records["1920230141"] if event["act"] == "A.S. 541"]
    assert raised_hands["stage"] == "reading" and raised_hands["scrutiny"] == "showOfHands"
    assert raised_hands["unanimous"] and "totals" not in raised_hands
    assert "individualVotes" not in raised_hands and "groups" not in raised_hands


def test_senate_confidence_ballots_reconcile_to_official_nominal_and_group_totals():
    records = json.loads(OUTPUT.read_bytes())["records"]
    register = pipeline.ROOT / "docs/audit-parliamentary/senato-fiducie.csv"
    with register.open(encoding="utf-8", newline="") as stream:
        documented = list(csv.DictReader(stream))
    assert len(documented) == 18
    for row in documented:
        vote, = [
            event for event in records[row["lawId"]]
            if (event["chamber"], event["act"], event["date"]) == ("senate", row["act"], row["date"])
        ]
        assert vote["stage"] == "confidence" and vote["scrutiny"] == "nominal"
        assert vote["source"] == (row["rdfSource"] or row["nominalSheet"])
        assert vote["totals"] == {position: int(row[position]) for position in ("for", "against", "abstained")}
        assert {position: len(voters) for position, voters in vote["individualVotes"].items()} == vote["totals"]
        assert {position: sum(group[position] for group in vote["groups"]) for position in vote["totals"]} == vote["totals"]
