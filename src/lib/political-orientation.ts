import { electoralLists, ballotOptionId } from "./electoral-lists";
import { latestPollsAt, type Survey } from "./party-polling";
import { allocateSeats } from "./seats";

export const orientations = [
  "left",
  "centre",
  "right",
  "unclassified",
] as const;
type Orientation = (typeof orientations)[number];
type Classification = {
  bloc: Exclude<Orientation, "unclassified">;
  validFrom: string;
  validThrough?: string;
  source: string;
};

const chesEurope2024 = "https://www.chesdata.eu/ches-europe/";
const ches = {
  validFrom: "2024-12-17",
  source: chesEurope2024,
};

export const partyOrientations: Partial<Record<string, Classification>> = {
  "it-ir-04": { ...ches, bloc: "right" },
  "it-ir-20": { ...ches, bloc: "right" },
  "it-ir-29": { ...ches, bloc: "left" },
  "it-ir-41": { ...ches, bloc: "right" },
  "it-ir-47": { ...ches, bloc: "left" },
  "it-ir-51": { ...ches, bloc: "left" },
  "it-ir-52": {
    bloc: "centre",
    validFrom: "2025-09-04",
    source:
      "https://www.italiaviva.it/campobasso_italia_viva_entra_in_comune_borghi_costruire_centro_che_guarda_a_sinistra",
  },
  "it-ir-63": { ...ches, bloc: "left" },
  "it-ir-78": {
    bloc: "right",
    validFrom: "2026-11-27",
    source:
      "https://www.gazzettaufficiale.it/eli/gu/2026/11/27/277/sg/pdf#page=123",
  },
};

export function politicalOrientation(polls: Survey[], asOf: string) {
  const selected = latestPollsAt(polls, asOf);
  if (selected.length < 2) return undefined;
  const weighted = { left: 0, centre: 0, right: 0, unclassified: 0 };
  for (const poll of selected) {
    const total = poll.results.reduce((sum, row) => sum + row.share, 0);
    for (const row of poll.results) {
      const id = ballotOptionId(row, poll.fieldworkEnd);
      const classification = id
        ? (partyOrientations[id] ?? electoralLists[id])
        : undefined;
      const applicable =
        classification &&
        classification.validFrom <= poll.fieldworkEnd &&
        (!classification.validThrough ||
          poll.fieldworkEnd <= classification.validThrough);
      const orientation = applicable ? classification.bloc : "unclassified";
      weighted[orientation] += (row.share / total) * poll.sampleSize;
    }
  }
  const tenths = allocateSeats(
    orientations.map((key) => weighted[key]),
    1_000,
  );
  return {
    pollsters: selected.map(({ pollster }) => pollster).sort(),
    shares: orientations
      .map((id, index) => ({ id, share: tenths[index] / 10 }))
      .sort((a, b) => b.share - a.share),
  };
}
