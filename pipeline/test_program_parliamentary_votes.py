import json

import pytest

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
