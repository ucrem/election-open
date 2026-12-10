"""Compare territorial priors for Futuro Nazionale on a fixed polling snapshot."""

import argparse
from hashlib import sha256
import json
from pathlib import Path

import numpy as np

from pipeline.build_municipal_projection import GROUPS, NEW_PARTY, fit_projection, national_targets

OUTPUT = Path("docs/territorial-backtest/futuro-profile-scenarios.json")


def describe(shares, published):
    p05, median, p95 = np.quantile(shares, (0.05, 0.5, 0.95))
    return {
        "p05": round(float(p05), 4),
        "median": round(float(median), 4),
        "p95": round(float(p95), 4),
        "meanAbsoluteDifferenceVersusPublishedPP": round(float(np.abs(shares - published).mean()), 4),
    }


def aggregate(votes, areas):
    keys, index = np.unique(areas, return_inverse=True)
    totals = np.zeros((len(keys), votes.shape[1]))
    np.add.at(totals, index, votes)
    np.testing.assert_allclose(totals.sum(axis=0), votes.sum(axis=0), atol=1e-7, rtol=0)
    return totals / totals.sum(axis=1, keepdims=True) * 100


def spillover(votes, reference, turnout, partitions):
    local = np.abs(votes - reference) / turnout[:, None] * 100
    geographic = {
        level: np.abs(aggregate(votes, keys) - aggregate(reference, keys))
        for level, keys in partitions.items()
    }
    return {
        group: {
            "municipalMeanAbsolutePP": round(float(local[:, j].mean()), 6),
            "municipalWeightedMeanAbsolutePP": round(float(np.average(local[:, j], weights=turnout)), 6),
            "municipalUnder500MeanAbsolutePP": round(float(local[turnout < 500, j].mean()), 6),
            "municipalP95AbsolutePP": round(float(np.quantile(local[:, j], 0.95)), 6),
            "provinceMeanAbsolutePP": round(float(geographic["province"][:, j].mean()), 6),
            "regionMeanAbsolutePP": round(float(geographic["region"][:, j].mean()), 6),
        }
        for j, group in enumerate(GROUPS) if group != NEW_PARTY
    }


def scenarios(data):
    names = ("municipal-votes-2022", "municipal-projection-summary", "municipal-projection", "national-polls-history")
    sources = {name: (data / f"{name}.json").read_bytes() for name in names}
    baseline, archived, geography, history = (json.loads(sources[name]) for name in names)
    assert baseline["groups"] == archived["groups"] == list(GROUPS)
    relevant_polls = [p for p in history["polls"] if p["documentId"] in archived["polls"]]
    as_of, ids, target = national_targets({"polls": relevant_polls})
    assert as_of == archived["asOf"] and ids == archived["polls"]
    np.testing.assert_allclose(100 * target, archived["targets"], atol=0.00005, rtol=0)
    rows = [row for row in geography["municipalities"] if row.get("projected")]
    assert len(rows) == archived["projectedMunicipalityCount"]
    rows = sorted(rows, key=lambda row: row["id"])
    ballots = np.array([baseline["municipalities"][str(row["id"])] for row in rows], dtype=float)
    turnout = ballots[:, 0]
    f = GROUPS.index(NEW_PARTY)
    history = ballots[:, 1:].copy()
    proxy = history[:, f].copy()
    np.testing.assert_allclose(proxy, (history[:, GROUPS.index("it-ir-04")] + history[:, GROUPS.index("it-ir-41")]) / 2)
    history[:, f] = 0
    np.testing.assert_array_equal(history.sum(axis=1), turnout)

    uniform = np.full(len(rows), proxy.mean())
    proportional = turnout / turnout.sum() * proxy.sum()
    partitions = {
        "province": [row["provinceId"] for row in rows],
        "region": [row["regionId"] for row in rows],
    }
    results = {}
    published = np.array([row["projected"]["shares"][f] for row in rows])
    fits = {}
    for model, prior in (
        ("constantVotes", uniform),
        ("proportionalToValidVotes", proportional),
        ("publishedFdiLegaProxy", proxy),
        ("halfProxyHalfProportional", 0.5 * (proxy + proportional)),
    ):
        start = history + target
        start[:, f] += prior
        fits[model] = fit_projection(start, turnout, target)

    proportional_floor = (turnout / turnout.mean())[:, None] * target
    fits["currentFloorWithoutProxy"] = fit_projection(history + target, turnout, target)
    fits["proportionalFloorWithoutProxy"] = fit_projection(history + proportional_floor, turnout, target)
    start = history + proportional_floor
    start[:, f] += proxy
    fits["proportionalFloorWithProxy"] = fit_projection(start, turnout, target)

    local = history / turnout[:, None]
    national = history.sum(axis=0) / turnout.sum()
    shifted = np.maximum(0, local + target - national)
    shifted /= shifted.sum(axis=1, keepdims=True)
    fits["hybridSwingV1"] = fit_projection((0.75 * shifted + 0.25 * target) * turnout[:, None], turnout, target)
    existing = fits["publishedFdiLegaProxy"]
    np.testing.assert_allclose(existing[:, f] / turnout * 100, published, atol=0.00005, rtol=0)
    existing_aggregate = {level: aggregate(existing, keys) for level, keys in partitions.items()}

    for model, votes in fits.items():
        np.testing.assert_allclose(votes.sum(axis=1), turnout, atol=1e-7, rtol=0)
        np.testing.assert_allclose(votes.sum(axis=0), target * turnout.sum(), atol=0.01, rtol=0)
        assert np.isfinite(votes).all() and (votes >= 0).all()
        share = votes[:, f] / turnout * 100
        results[model] = {
            "municipalities": describe(share, published),
            "municipalitiesUnder500ValidVotes": describe(share[turnout < 500], published[turnout < 500]),
            "municipalitiesWithAtLeast5000ValidVotes": describe(share[turnout >= 5000], published[turnout >= 5000]),
            **{
                level: describe(aggregate(votes, keys)[:, f], existing_aggregate[level][:, f])
                for level, keys in partitions.items()
            },
        }

    return {
        "kind": "scenario comparison without observed Futuro Nazionale results",
        "sourceSha256": {name: sha256(value).hexdigest() for name, value in sources.items()},
        "polls": ids,
        "asOf": as_of,
        "municipalities": len(rows),
        "municipalitiesUnder500ValidVotes": int((turnout < 500).sum()),
        "municipalitiesWithAtLeast5000ValidVotes": int((turnout >= 5000).sum()),
        "futuroNazionaleNationalPercent": round(float(100 * target[f]), 8),
        "profileScenarios": results,
        "spilloverOnOtherListsAtFixedNationalTargets": {
            "publishedProxyVersusCurrentFloorWithoutProxy": spillover(
                existing, fits["currentFloorWithoutProxy"], turnout, partitions,
            ),
            "proportionalFloorWithProxyVersusWithoutProxy": spillover(
                fits["proportionalFloorWithProxy"], fits["proportionalFloorWithoutProxy"], turnout, partitions,
            ),
            "publishedProxyVersusProportionalFloorWithoutProxy": spillover(
                existing, fits["proportionalFloorWithoutProxy"], turnout, partitions,
            ),
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path, help="directory with the four Italian public assets")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    result = scenarios(args.snapshot)
    if args.check:
        if json.loads(OUTPUT.read_bytes()) != result:
            raise SystemExit(f"{OUTPUT} differs from the computed scenario comparison")
    else:
        OUTPUT.write_bytes((json.dumps(result, ensure_ascii=False, indent=2) + "\n").encode())


if __name__ == "__main__":
    main()
