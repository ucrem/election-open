import { expect, it } from "vitest";
import municipalities from "../../public/data/v1/it/municipal-projection.json";
import baseline from "../../public/data/v1/it/municipal-votes-2022.json";
import { dashboardProjection } from "./dashboard-projection";
import { municipalProjection } from "./municipal-projection";
import {
  currentPollCutoff,
  latestPollsAt,
  latestPublishedPoll,
  nationalPolling,
} from "./party-polling";
import {
  fittedMunicipalVotes,
  projectedResult,
  projectionSeedVote,
} from "./projection-fit";

it("replays the archived download from the same ballots in TypeScript", () => {
  const { groups, unattributedGroups, polls, asOf } = municipalProjection;
  const selected = nationalPolling.polls.filter(({ documentId }) =>
    polls.includes(documentId),
  );
  const runtime = dashboardProjection(selected, asOf);
  expect(runtime.modelVersion).toBe(municipalProjection.modelVersion);
  expect(runtime.targets.map((share) => Number(share.toFixed(4)))).toEqual(
    municipalProjection.targets,
  );

  const rows = new Map(Object.entries(baseline.municipalities));
  for (const { id, projected } of municipalities.municipalities) {
    const row = rows.get(String(id));
    if (!row) {
      expect(projected).toBeUndefined();
      continue;
    }
    expect(
      projectedResult(
        groups,
        fittedMunicipalVotes(row, runtime.fit!),
        unattributedGroups,
      ),
    ).toEqual(projected);
  }
  expect(runtime.provinces).toEqual(municipalProjection.provinces);
  expect(runtime.regions).toEqual(municipalProjection.regions);
});

it("conserves the selected average and latest-poll targets across all municipalities", () => {
  const current = nationalPolling.polls;
  const latest = latestPublishedPoll(current)!;
  for (const cohort of [[latest], latestPollsAt(current, currentPollCutoff)]) {
    const runtime = dashboardProjection(cohort, currentPollCutoff);
    const votes = runtime.groups.map(() => 0);
    let turnout = 0;
    for (const row of Object.values(baseline.municipalities)) {
      const local = fittedMunicipalVotes(row, runtime.fit!);
      expect(local.every((value) => Number.isFinite(value) && value >= 0)).toBe(
        true,
      );
      expect(
        Math.abs(local.reduce((sum, value) => sum + value, 0) - row[0]),
      ).toBeLessThan(1e-8);
      turnout += row[0];
      local.forEach((value, i) => {
        votes[i] += value;
      });
    }
    votes.forEach((value, i) =>
      expect(
        Math.abs(value - (runtime.targets[i] / 100) * turnout),
      ).toBeLessThan(0.01),
    );
  }
});

it("scales the prior for tiny ballots and withholds indistinguishable leaders", () => {
  expect(projectionSeedVote([1, 1, 0], 1, 0.2, 1000)).toBeCloseTo(0.0002, 10);
  expect(projectionSeedVote([1000, 1000], 1, 0.2, 1000)).toBeCloseTo(0.2, 10);
  expect(
    fittedMunicipalVotes([0], {
      factors: [1, 0],
      targets: [1, 0],
      meanValidVotes: 100,
    }),
  ).toEqual([0, 0]);
  const groups = ["observed", "new", "another-new"];
  expect(projectedResult(groups, [40, 35, 25], groups.slice(1))).toEqual({
    id: null,
    share: null,
    shares: [40, null, null],
    unattributedShare: 60,
  });
  expect(projectedResult(groups, [60, 40, 0], groups.slice(1))).toEqual({
    id: "observed",
    share: 60,
    shares: [60, null, null],
    unattributedShare: 40,
  });
});
