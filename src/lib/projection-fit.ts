import hybrid from "../../data/it/territorial-hybrid-model.json";

export type ProjectionFit = {
  factors: number[];
  targets: number[];
  hybrid?: { origin: number[]; unobserved: number };
};

export function hybridOriginShares(rows: number[][], unobserved: number) {
  const sums = rows[0].slice(1).map(() => 0);
  for (const row of rows)
    sums.forEach((_, index) => {
      if (index !== unobserved) sums[index] += row[index + 1];
    });
  const total = sums.reduce((sum, votes) => sum + votes, 0);
  return sums.map((votes) => votes / total);
}

function hybridWeights(
  row: number[],
  targets: number[],
  { origin, unobserved }: NonNullable<ProjectionFit["hybrid"]>,
) {
  const swung = targets.map((target, index) => {
    const historical = index === unobserved ? 0 : row[index + 1] / row[0];
    return Math.max(0, historical + target - origin[index]);
  });
  const sum = swung.reduce((total, share) => total + share, 0);
  return swung.map(
    (share, index) =>
      ((1 - hybrid.nationalBlend) * share) / sum +
      hybrid.nationalBlend * targets[index],
  );
}
export type MunicipalVotes = {
  ballotsSha256: string;
  geographySha256: string;
  groups: string[];
  municipalities: Partial<Record<number, number[]>>;
};

export function fittedMunicipalVotes(
  row: number[],
  { factors, targets, hybrid }: ProjectionFit,
) {
  const turnout = row[0];
  const weights = hybrid
    ? hybridWeights(row, targets, hybrid)
    : targets.map((target, index) => row[index + 1] + target);
  const votes = factors.map((factor, index) => weights[index] * factor);
  const total = votes.reduce((sum, vote) => sum + vote, 0);
  return votes.map((vote) => (vote / total) * turnout);
}

export function projectedResult(groups: string[], votes: number[]) {
  const total = votes.reduce((sum, vote) => sum + vote, 0);
  const shares = votes.map((vote) => (100 * vote) / total);
  const leader = votes.indexOf(Math.max(...votes));
  return { id: groups[leader], share: shares[leader], shares };
}
