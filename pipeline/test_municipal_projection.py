import json

import numpy as np

from pipeline.build_municipal_projection import (
    DATA,
    GROUPS,
    fit_projection,
    national_targets,
)


def test_fitting_preserves_local_totals_and_matches_weighted_national_shares():
    seed = np.array([[8.0, 2.0], [1.0, 9.0]])
    turnout = np.array([100, 300])
    targets = np.array([0.6, 0.4])

    projected = fit_projection(seed, turnout, targets)

    np.testing.assert_allclose(projected.sum(axis=1), turnout)
    np.testing.assert_allclose(projected.sum(axis=0) / turnout.sum(), targets, atol=0.000025)
    assert projected[0, 0] / turnout[0] > projected[1, 0] / turnout[1]


def test_national_targets_are_based_on_the_latest_poll_from_each_institute():
    snapshot = json.loads((DATA / "national-polls.json").read_bytes())
    snapshot["polls"] = [poll for poll in snapshot["polls"] if poll["publishedAt"] <= "2026-12-02"]
    _, documents, targets = national_targets(snapshot)

    selected_pollsters = {
        row["pollster"] for row in snapshot["polls"] if row["documentId"] in documents
    }
    assert len(documents) == len(selected_pollsters)
    assert len(targets) == len(GROUPS)
    assert (targets > 0).all()
    np.testing.assert_allclose(targets.sum(), 1)


def test_projection_waits_for_a_comparable_ballot_and_can_fit_zero_vote_groups():
    snapshot = {
        "polls": [{
            "documentId": 1,
            "pollster": "Example",
            "publishedAt": "2026-12-02",
            "fieldworkEnd": "2026-12-01",
            "results": [{"partyId": "it-ir-04", "label": "Fratelli d’Italia", "share": 30}],
            "sampleSize": 1000,
        }],
    }
    assert national_targets(snapshot) is None
    projected = fit_projection(np.array([[7.0, 3.0], [1.0, 9.0]]), np.array([100, 300]), np.array([1.0, 0.0]))
    np.testing.assert_array_equal(projected, [[100, 0], [300, 0]])


def test_centre_of_calenda_is_a_dated_projection_group_without_a_party_id():
    from pipeline.build_municipal_projection import poll_group

    row = {"label": "Il Centro di Calenda", "share": 3}
    assert poll_group(row, "2026-11-30") == "other"
    assert poll_group(row, "2026-12-01") == "centre-lists"
