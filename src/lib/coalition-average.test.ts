import { expect, it } from "vitest";
import { coalitionAverage } from "./coalition-average";
import { nationalHistory, nationalPolling } from "./party-polling";

const polls = [...nationalPolling.polls, ...nationalHistory.polls];
const onlyNumbers = polls.find(({ documentId }) => documentId === 14480)!;
const youTrend = polls.find(({ documentId }) => documentId === 14482)!;
const cutoff = "2026-12-08";

it("weights reviewed list totals and skips the direct coalition ballot", () => {
  const result = coalitionAverage([onlyNumbers, youTrend], cutoff);
  expect(result.selectedCount).toBe(2);
  expect(
    result.sources.find(({ pollster }) => pollster === "YouTrend")?.centreLeft,
  ).toBeCloseTo(45.2);
  expect(result.shares?.centreLeft).toBeCloseTo(
    (44.8 * 1000 + 45.2 * 1610) / 2610,
  );
  expect(result.shares?.centreRight).toBeCloseTo(
    (42.6 * 1000 + 40.7 * 1610) / 2610,
  );
});

it("withholds the average when the newest wave has no reviewed composition", () => {
  const newer = {
    ...youTrend,
    documentId: 99999,
    coalitionComposition: undefined,
    fieldworkEnd: "2026-12-06",
    publishedAt: "2026-12-07",
  };
  const result = coalitionAverage([onlyNumbers, youTrend, newer], cutoff);
  expect(result.selectedCount).toBe(2);
  expect(result.sources.map(({ pollster }) => pollster)).toEqual([
    "Only Numbers",
  ]);
  expect(result.shares).toBeUndefined();
});
