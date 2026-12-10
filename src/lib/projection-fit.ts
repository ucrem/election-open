export type ProjectionFit = { factors: number[]; targets: number[] };
export type MunicipalVotes = {
  ballotsSha256: string;
  geographySha256: string;
  groups: string[];
  municipalities: Partial<Record<number, number[]>>;
};

export function fittedMunicipalVotes(
  row: number[],
  { factors, targets }: ProjectionFit,
) {
  const turnout = row[0];
  const votes = factors.map(
    (factor, index) => (row[index + 1] + targets[index]) * factor,
  );
  const total = votes.reduce((sum, vote) => sum + vote, 0);
  return votes.map((vote) => (vote / total) * turnout);
}

export function projectedResult(groups: string[], votes: number[]) {
  const total = votes.reduce((sum, vote) => sum + vote, 0);
  const shares = votes.map((vote) => (100 * vote) / total);
  const leader = votes.indexOf(Math.max(...votes));
  return { id: groups[leader], share: shares[leader], shares };
}
