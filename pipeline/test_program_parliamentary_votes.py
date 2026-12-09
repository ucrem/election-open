import json

import pytest

from pipeline.program_parliamentary_votes import CONFIRMED, INDEX, OUTPUT, merge_confirmed


def test_official_readings_and_fiducia_are_present_without_disclosing_secret_ballots():
    records = json.loads(OUTPUT.read_bytes())["records"]
    histories = [records["1920260180"], records["1920250080"]]
    assert [[event["session"] for event in history] for history in histories] == [[691, 454, 723], [487, 312]]
    assert [[event["reading"] for event in history] for history in histories] == [[1, 2, 3], [1, 2]]
    assert histories[0][1]["totals"] == {"for": 113, "against": 71, "abstained": 2}
    assert histories[1][1]["stage"] == "confidence"
    assert histories[1][1]["totals"] == {"for": 109, "against": 69, "abstained": 1}
    for event in histories[0][::2]:
        assert event["scrutiny"] == "secret"
        assert not {"groups", "individualVotes"} & event.keys()


def test_secret_confirmation_rejects_personal_attributions():
    index = json.loads(INDEX.read_bytes())
    confirmation = json.loads(CONFIRMED.read_bytes())["1920260180"][0]
    with pytest.raises(ValueError, match="secret vote"):
        merge_confirmed(index, {}, [], {"1920260180": [{**confirmation, "names": {"for": []}}]})
