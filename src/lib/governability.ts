import { italianElectoralLaw } from "./italian-electoral-law";

type BallotResult = { id: string; share: number };

export const governabilityThreshold = italianElectoralLaw.voteThreshold;
export const governabilitySeats = italianElectoralLaw.bonusSeats;

export function ballotLeader<T extends BallotResult>(results: readonly T[]) {
  const [first, second] = results.toSorted((a, b) => b.share - a.share);
  if (!first || first.id === "other" || first.share === second?.share) {
    return undefined;
  }
  return first;
}

export function governabilityWinner<T extends BallotResult>(
  camera: readonly T[],
  senato: readonly T[],
) {
  const cameraLeader = ballotLeader(camera);
  const senateLeader = ballotLeader(senato);
  if (
    cameraLeader &&
    senateLeader &&
    cameraLeader.id === senateLeader.id &&
    cameraLeader.share >= governabilityThreshold &&
    senateLeader.share >= governabilityThreshold
  ) {
    return cameraLeader;
  }
  return undefined;
}
