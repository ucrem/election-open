"""Replay the three approved D backtests with the production initializer and IPF."""

import argparse
import importlib.util
import json
from pathlib import Path
import sys

import numpy as np

from pipeline.build_municipal_projection import fit_projection, proportional_seed


def frozen_module(name, checkout):
    qualified = f"pipeline.{name}"
    spec = importlib.util.spec_from_file_location(qualified, checkout / f"pipeline/{name}.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules[qualified] = module
    spec.loader.exec_module(module)
    return module


def replay(research, inputs):
    backtest = frozen_module("backtest_territorial", research)
    frozen_module("research_territorial", research)
    holdout = frozen_module("validate_territorial_candidate", research)
    docs = research / "docs/territorial-backtest"
    config = json.loads((docs / "config.json").read_bytes())
    settings = json.loads((docs / "research-config.json").read_bytes())
    early = json.loads((docs / "holdout-2018.json").read_bytes())
    backtest.verified_inputs(config, inputs, False)
    holdout.supplemental_inputs(settings, inputs, False)
    holdout.supplemental_inputs(early, inputs, False)

    before, _ = holdout.votes(inputs / "electio-2013.csv.gz")
    after, holdout_geo = holdout.votes(inputs / "electio-2018.csv.gz")
    groups = [*early["shares"], "other"]
    shares = np.array([*early["shares"].values(), 100 - sum(early["shares"].values())]) / 100
    camera18 = holdout.cohort_for(groups, before, after, holdout_geo, None)

    geo = backtest.geography(inputs)
    camera22 = backtest.build_cohort(config, "camera", "camera18.zip", "camera22.csv", inputs, geo)
    europe24 = backtest.build_cohort(config, "europe", "europe19.zip", "europe24.zip", inputs, geo)
    camera22_target = backtest.poll_target(
        {**config, "polls": [*config["polls"], *settings["additionalPolls"]]}, camera22.groups,
    )
    europe24_target = backtest.poll_target(settings["europePollTarget"], europe24.groups)
    report = {}
    for label, cohort, target, expected in (
        ("camera2018", camera18, shares, (11.60, 4.77)),
        ("camera2022", camera22, camera22_target, (5.85, 2.88)),
        ("europe2024", europe24, europe24_target, (6.52, 3.22)),
    ):
        turnout = cohort.seed.sum(axis=1)
        report[label] = {}
        for model, seed, expected_error in (
            ("C", cohort.seed + target, expected[0]),
            ("D", proportional_seed(cohort.seed, turnout, target), expected[1]),
        ):
            fitted = fit_projection(seed, turnout, target)
            holdout.validate_structure(fitted, cohort, target, True)
            score = backtest.scores(model, fitted, cohort.observed, cohort.provinces, cohort.regions,
                                    cohort.groups, cohort.new_lists, cohort.leaders, [50, 95])
            assert round(score["municipalMAE"], 2) == expected_error, score
            report[label][model] = {key: score[key] for key in (
                "municipalities", "municipalMAE", "voteWeightedMAE", "provinceMAE",
                "regionMAE", "newListMAE", "leaderAccuracy",
            )}
            report[label][model]["maxNationalResidualVotes"] = float(
                np.max(np.abs(fitted.sum(axis=0) - target * turnout.sum()))
            )
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("research_checkout", type=Path)
    parser.add_argument("inputs", type=Path)
    args = parser.parse_args()
    print(json.dumps(replay(args.research_checkout.resolve(), args.inputs.resolve()), indent=2))


if __name__ == "__main__":
    main()
