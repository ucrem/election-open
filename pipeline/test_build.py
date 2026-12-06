import json

import pytest

from pipeline.build import DEMO_INPUT, snapshot


def test_snapshot_is_reproducible_and_weights_eligible_polls():
    original = DEMO_INPUT.read_bytes()
    output = snapshot(original)
    assert output == snapshot(original)
    assert output["series"][0] == {
        "date": "2026-09-12", "pollCount": 1, "shares": [27, 24, 21, 17, 11],
    }
    latest = output["series"][-1]
    assert latest["date"] == "2026-11-29"
    assert latest["pollCount"] == 3
    assert latest["shares"][0] == pytest.approx((30 * 1200 + 33 * 1050 + 32 * 1300) / 3550, abs=1e-4)


@pytest.mark.parametrize(
    ("field", "value"),
    [("sampleSize", True), ("shares", [10, 10, 10, 10, 10]), ("fieldworkEnd", "2027-01-01")],
)
def test_invalid_polls_are_rejected(field, value):
    raw = json.loads(DEMO_INPUT.read_bytes())
    raw["polls"][0][field] = value
    with pytest.raises(ValueError):
        snapshot(json.dumps(raw).encode())


def test_a_poll_cannot_influence_dates_before_its_publication():
    raw = json.loads(DEMO_INPUT.read_bytes())
    raw["polls"][1]["fieldworkEnd"] = "2026-09-10"
    first_point = snapshot(json.dumps(raw).encode())["series"][0]
    assert first_point["pollCount"] == 1
    assert first_point["shares"][0] == 27
