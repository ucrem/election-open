import { compositionFitsBallot } from "./coalition-composition";
import { normalizeLabel } from "./electoral-lists";
import { latestPollsAt, type Survey } from "./party-polling";

function coalitionListShares(poll: Survey) {
  const composition = poll.coalitionComposition;
  if (!composition || !compositionFitsBallot(composition, poll.results)) return;

  const left = new Set(composition.centreLeft.map(normalizeLabel));
  const right = new Set(composition.centreRight.map(normalizeLabel));
  const lists = poll.results.map(({ label, share }) => {
    const key = normalizeLabel(label);
    const group = left.has(key)
      ? "centreLeft"
      : right.has(key)
        ? "centreRight"
        : "unassigned";
    return { label, share, group } as const;
  });
  const total = lists.reduce((sum, { share }) => sum + share, 0);
  if (!Number.isFinite(total) || Math.abs(total - 100) > 0.21) return;

  const share = (group: (typeof lists)[number]["group"]) =>
    (100 *
      lists
        .filter((list) => list.group === group)
        .reduce((sum, { share }) => sum + share, 0)) /
    total;

  return {
    documentId: poll.documentId,
    pollster: poll.pollster,
    sampleSize: poll.sampleSize,
    fieldworkEnd: poll.fieldworkEnd,
    publishedAt: poll.publishedAt,
    source: composition.source,
    questionType: poll.questionType,
    total,
    lists,
    centreLeft: share("centreLeft"),
    centreRight: share("centreRight"),
    unassigned: share("unassigned"),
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
  const average = (side: "centreLeft" | "centreRight" | "unassigned") =>
    sources.reduce((sum, poll) => sum + poll[side] * poll.sampleSize, 0) /
    sampleSize;
  return {
    selectedCount: selected.length,
    sources,
    sampleSize,
    shares: {
      centreLeft: average("centreLeft"),
      centreRight: average("centreRight"),
      unassigned: average("unassigned"),
    },
  };
}
