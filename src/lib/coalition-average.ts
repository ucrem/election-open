import scenarios from "../../data/it/coalition-list-scenarios.json";
import { normalizeLabel } from "./electoral-lists";
import { latestPollsAt, type Survey } from "./party-polling";

type CoalitionScenario = {
  publishedAt: string;
  source: string;
  centreLeft: string[];
  centreRight: string[];
};

const reviewedScenarios: Partial<Record<number, CoalitionScenario>> = scenarios;

function coalitionListShares(poll: Survey) {
  const scenario = reviewedScenarios[poll.documentId];
  if (!scenario || scenario.publishedAt !== poll.publishedAt) return;

  const results = new Map(
    poll.results.map(({ label, share }) => [normalizeLabel(label), share]),
  );
  const left = scenario.centreLeft.map(normalizeLabel);
  const right = scenario.centreRight.map(normalizeLabel);
  const assigned = [...left, ...right];
  if (
    results.size !== poll.results.length ||
    new Set(assigned).size !== assigned.length ||
    assigned.some((label) => !results.has(label))
  ) {
    return;
  }

  const total = poll.results.reduce((sum, { share }) => sum + share, 0);
  const share = (labels: string[]) =>
    (100 * labels.reduce((sum, label) => sum + (results.get(label) ?? 0), 0)) /
    total;

  return {
    pollster: poll.pollster,
    sampleSize: poll.sampleSize,
    source: scenario.source,
    centreLeft: share(left),
    centreRight: share(right),
  };
}

export function coalitionAverage(polls: Survey[], asOf: string) {
  return coalitionTotals(latestPollsAt(polls, asOf), 2);
}

export function coalitionTotals(
  selected: readonly Survey[],
  minimumPolls: number,
) {
  const sources = selected.flatMap((poll) => {
    const shares = coalitionListShares(poll);
    return shares ? [shares] : [];
  });
  if (sources.length < minimumPolls || sources.length !== selected.length) {
    return { selectedCount: selected.length, sources };
  }

  const sampleSize = sources.reduce((sum, poll) => sum + poll.sampleSize, 0);
  const average = (side: "centreLeft" | "centreRight") =>
    sources.reduce((sum, poll) => sum + poll[side] * poll.sampleSize, 0) /
    sampleSize;
  return {
    selectedCount: selected.length,
    sources,
    shares: {
      centreLeft: average("centreLeft"),
      centreRight: average("centreRight"),
    },
  };
}
