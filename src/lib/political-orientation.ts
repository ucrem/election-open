import { politicalMacroareaIds } from "./political-macroareas";
import {
  orientationBallotId,
  politicalMacroarea,
} from "./political-orientation-register";
import { latestPollsAt, type Survey } from "./party-polling";
import { allocateSeats } from "./seats";

export function politicalOrientation(polls: Survey[], asOf: string) {
  const selected = latestPollsAt(polls, asOf);
  if (selected.length < 2) return undefined;
  const weighted = { left: 0, centre: 0, right: 0, unclassified: 0 };
  for (const poll of selected) {
    const total = poll.results.reduce((sum, row) => sum + row.share, 0);
    for (const row of poll.results) {
      const area = politicalMacroarea(
        orientationBallotId(row),
        poll.fieldworkEnd,
      );
      weighted[area] += (row.share / total) * poll.sampleSize;
    }
  }
  const tenths = allocateSeats(
    politicalMacroareaIds.map((key) => weighted[key]),
    1_000,
  );
  return {
    pollsters: selected.map(({ pollster }) => pollster).sort(),
    shares: politicalMacroareaIds
      .map((id, index) => ({ id, share: tenths[index] / 10 }))
      .sort((a, b) => b.share - a.share),
  };
}
