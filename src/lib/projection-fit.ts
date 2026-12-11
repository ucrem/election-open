export type ProjectionFit = {
  factors: number[];
  targets: number[];
  meanValidVotes: number;
};
export type MunicipalVotes = {
  ballotsSha256: string;
  geographySha256: string;
  modelVersion: string;
  unattributedGroups: string[];
  groups: string[];
  municipalities: Partial<Record<number, number[]>>;
};

export function projectionSeedVote(
  row: number[],
  index: number,
  target: number,
  meanValidVotes: number,
) {
  return (row[index + 1] ?? 0) + (row[0] / meanValidVotes) * target;
}

export function fittedMunicipalVotes(
  row: number[],
  { factors, targets, meanValidVotes }: ProjectionFit,
) {
  const turnout = row[0];
  if (!turnout) return factors.map(() => 0);
  const votes = factors.map(
    (factor, index) =>
      projectionSeedVote(row, index, targets[index], meanValidVotes) * factor,
  );
  const total = votes.reduce((sum, vote) => sum + vote, 0);
  return votes.map((vote) => (vote / total) * turnout);
}

export function projectedResult(
  groups: string[],
  votes: number[],
  unattributedGroups: readonly string[],
) {
  const total = votes.reduce((sum, vote) => sum + vote, 0);
  const percentage = (vote: number) => Math.round((1e6 * vote) / total) / 1e4;
  const shares = votes.map((vote, index) =>
    unattributedGroups.includes(groups[index]) ? null : percentage(vote),
  );
  const unattributedShare = percentage(
    votes.reduce(
      (sum, vote, index) => sum + (shares[index] === null ? vote : 0),
      0,
    ),
  );
  const leadingShare = Math.max(...shares.filter((share) => share !== null));
  const leadingIndex = shares.indexOf(leadingShare);
  const clear =
    leadingShare > unattributedShare &&
    shares.lastIndexOf(leadingShare) === leadingIndex;
  return {
    id: clear ? groups[leadingIndex] : null,
    share: clear ? leadingShare : null,
    shares,
    unattributedShare,
  };
}
