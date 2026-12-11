"""Reconcile D with the archived production inputs and measure its sensitivity."""

import argparse
from collections import Counter
import csv
import gzip
from hashlib import sha256
import json
from pathlib import Path

import numpy as np

from pipeline.build_municipal_projection import (
    DATA, GROUPS, MODEL_VERSION, UNATTRIBUTED_GROUPS, fit_projection, national_targets,
    projected_result, proportional_seed,
)


def load(directory, name):
    return json.loads((directory / f"{name}.json").read_bytes())


def compare(matrix, reference, areas, turnout):
    difference = 100 * (matrix - reference) / turnout[:, None]
    return {
        group: {
            "meanAbsolutePp": float(np.abs(values).mean()),
            "p95AbsolutePp": float(np.quantile(np.abs(values), .95)),
            "maximum": {
                "municipality": areas[index]["name"],
                "istat": areas[index]["id"],
                "validVotes": int(turnout[index]),
                "signedPp": float(values[index]),
            },
        }
        for group, values in zip(GROUPS, difference.T, strict=True)
        for index in [int(np.abs(values).argmax())]
    }


def audit(previous, differences):
    manifest = load(previous, "publication")
    for file, digest in manifest["sha256"].items():
        assert sha256((previous / file).read_bytes()).hexdigest() == digest, file
    before = load(previous, "municipal-projection-summary")
    after = load(DATA, "municipal-projection-summary")
    assert after["modelVersion"] == MODEL_VERSION
    for key in ("asOf", "polls", "targets", "groups", "ballotsSha256", "geographySha256",
                "municipalityCount", "projectedMunicipalityCount"):
        assert before[key] == after[key], key
    ballots = {row["documentId"]: row for name in ("national-polls-history", "national-polls")
               for row in load(previous, name)["polls"]}
    _, ids, targets = national_targets({"polls": [ballots[doc] for doc in before["polls"]]})
    assert ids == before["polls"]
    np.testing.assert_array_equal(np.round(100 * targets, 4), after["targets"])
    baseline_c = load(previous, "municipal-votes-2022")
    baseline_d = load(DATA, "municipal-votes-2022")
    areas_c = load(previous, "municipal-projection")["municipalities"]
    areas_d = load(DATA, "municipal-projection")["municipalities"]
    assert len(areas_c) == len(areas_d) == before["municipalityCount"]
    for old, new in zip(areas_c, areas_d, strict=True):
        assert {k: v for k, v in old.items() if k != "projected"} == {
            k: v for k, v in new.items() if k != "projected"
        }
    assert gzip.decompress((DATA / "municipal-projection.json.gz").read_bytes()) == (
        DATA / "municipal-projection.json").read_bytes()
    areas = [row for row in areas_d if "projected" in row]
    assert len(areas) == before["projectedMunicipalityCount"]
    keys = [str(row["id"]) for row in areas]
    old = np.array([baseline_c["municipalities"][key] for key in keys])
    new = np.array([baseline_d["municipalities"][key] for key in keys])
    turnout = new[:, 0]
    np.testing.assert_array_equal(old[:, 0], turnout)
    np.testing.assert_array_equal(new[:, 1:].sum(axis=1), turnout)
    seed = proportional_seed(new[:, 1:], turnout, targets)
    c = fit_projection(old[:, 1:] + targets, turnout, targets)
    d = fit_projection(seed, turnout, targets)
    with_proxy = fit_projection(proportional_seed(old[:, 1:], turnout, targets), turnout, targets)
    # Sensitivity control: keep the residual exactly proportional in every area,
    # then balance documented profiles over the remaining mass.
    available = [i for i, group in enumerate(GROUPS) if group not in UNATTRIBUTED_GROUPS]
    unavailable = [i for i, group in enumerate(GROUPS) if group in UNATTRIBUTED_GROUPS]
    fixed = turnout[:, None] * targets
    remainder = targets[available].sum()
    fixed[:, available] = fit_projection(
        seed[:, available], turnout * remainder, targets[available] / remainder,
    )
    for votes in (c, d, with_proxy, fixed):
        assert np.isfinite(votes).all() and (votes >= 0).all()
        np.testing.assert_allclose(votes.sum(axis=1), turnout, atol=1e-8, rtol=0)
        np.testing.assert_allclose(votes.sum(axis=0), targets * turnout.sum(), atol=.01, rtol=0)

    lookup_c = {row["id"]: row["projected"] for row in areas_c if "projected" in row}
    for row, votes_c, votes_d, total in zip(areas, c, d, turnout, strict=True):
        np.testing.assert_allclose(100 * votes_c / total, lookup_c[row["id"]]["shares"],
                                   atol=.00005, rtol=0)
        assert projected_result(votes_d) == row["projected"], row["id"]

    levels = {}
    for level, field in (("provinces", "provinceId"), ("regions", "regionId")):
        labels = np.array([area[field] for area in areas])
        assert set(after[level]) == set(map(str, labels))
        max_change = 0
        withheld = 0
        for label in np.unique(labels):
            mask = labels == label
            result = projected_result(d[mask].sum(axis=0))
            stored = after[level][str(label)]["projected"]
            assert result["id"] == stored["id"]
            for got, expected in zip(result["shares"], stored["shares"], strict=True):
                assert got == expected or abs(got - expected) <= .00011
            assert abs(result["unattributedShare"] - stored["unattributedShare"]) <= .00011
            withheld += stored["id"] is None
            max_change = max(max_change, float(np.max(
                np.abs((d[mask] - c[mask]).sum(axis=0)) * 100 / turnout[mask].sum()
            )))
        levels[level] = {"tested": len(after[level]), "maximumChangePp": max_change,
                         "leadingListWithheld": withheld}

    ranges = {}
    for label, mask in (("under500", turnout < 500), ("atLeast500", turnout >= 500)):
        delta = 100 * (d[mask] - c[mask]) / turnout[mask, None]
        ranges[label] = {"municipalities": int(mask.sum()), "meanAbsolutePp": float(np.abs(delta).mean())}
    with differences.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["istat", "name", "validVotes", "group", "modelC", "modelDResearch",
                         "modelDPublished", "residualPublished", "differencePp"])
        for area, votes_c, votes_d, total in zip(areas, c, d, turnout, strict=True):
            result = area["projected"]
            for index, group in enumerate(GROUPS):
                c_pp = 100 * votes_c[index] / total
                d_pp = 100 * votes_d[index] / total
                writer.writerow([area["id"], area["name"], int(total), group, c_pp, d_pp,
                                 result["shares"][index], result["unattributedShare"], d_pp - c_pp])
    return {
        "publicationC": manifest["publicationId"], "modelD": MODEL_VERSION,
        "documents": ids, "municipalities": len(areas), "sharePairs": len(areas) * len(GROUPS),
        "nationalResidualVotes": float(np.max(np.abs(d.sum(axis=0) - targets * turnout.sum()))),
        "geographyWithoutBaseline": len(areas_d) - len(areas),
        "resolvedLeadersChanged": sum(area["projected"]["id"] is not None
                                      and area["projected"]["id"] != lookup_c[area["id"]]["id"] for area in areas),
        "withheldFormerLeaders": dict(Counter(lookup_c[area["id"]]["id"]
                                      for area in areas if area["projected"]["id"] is None)),
        "levels": levels, "turnoutBands": ranges,
        "versusC": compare(d, c, areas, turnout),
        "effectOfRemovingProxyFromD": compare(d, with_proxy, areas, turnout),
        "effectOfFixedUnallocatedShare": compare(d, fixed, areas, turnout),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    result = audit(args.baseline, args.output / "municipal-differences.csv")
    (args.output / "summary.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
