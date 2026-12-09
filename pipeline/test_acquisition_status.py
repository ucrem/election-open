from pipeline.acquisition_status import acquisition_summary


def test_partial_scan_cannot_report_zero_confirmed_or_authorize_publication():
    status = acquisition_summary(complete=False, errors=2, review=3, publish=True)
    assert status["newWavesStatus"] == "unknown"
    assert status["temporaryErrors"] == 2
    assert status["requiresReview"] == 3
    assert status["publication"] == "blocked"


def test_distinguishes_complete_empty_and_failed_validation():
    assert acquisition_summary(complete=True)["newWavesStatus"] == "none"
    status = acquisition_summary(complete=True, new=1, valid=False, publish=True)
    assert status["newWavesStatus"] == "found"
    assert status["validation"] == "failed"
    assert status["publication"] == "blocked"
