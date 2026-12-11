import { electoralLists, ballotOptionId } from "./electoral-lists";
import { groupByPartyAlignment } from "./party-alignment";
import { getPartyAlignment, getPartyAlignmentReview } from "./party-details";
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
  bloc: Orientation;
  validFrom: string;
  validThrough?: string;
  source: string;
};

const pollingAlignmentStart = {
  "it-ir-04": "2024-12-17",
  "it-ir-05": "2026-08-08",
  "it-ir-20": "2024-12-17",
  "it-ir-29": "2024-12-17",
  "it-ir-41": "2024-12-17",
  "it-ir-51": "2025-02-16",
  "it-ir-52": "2025-09-04",
  "it-ir-56": "2025-05-15",
  "it-ir-63": "2026-10-19",
  "it-ir-74": "2025-06-28",
  "it-ir-78": "2026-06-14",
};

export const partyOrientationHistory: Partial<
  Record<string, Classification[]>
> = Object.fromEntries(
  Object.entries(pollingAlignmentStart).flatMap(([id, validFrom]) => {
    const alignment = getPartyAlignment(id, validFrom);
    if (!alignment || alignment.historical) return [];
    const bloc = groupByPartyAlignment[alignment.position];
    if (bloc === "cross-spectrum") return [];
    const initial = { bloc, validFrom, source: alignment.sourceUrl };
    const review = getPartyAlignmentReview(id);
    if (!review) return [[id, [initial]]];
    const validThrough = new Date(Date.parse(review.validFrom) - 86_400_000)
      .toISOString()
      .slice(0, 10);
    const reviewedBloc =
      review.status === "classified"
        ? groupByPartyAlignment[review.position]
        : "unclassified";
    return [
      [
        id,
        [
          { ...initial, validThrough },
          {
            bloc:
              reviewedBloc === "cross-spectrum" ? "unclassified" : reviewedBloc,
            validFrom: review.validFrom,
            source: review.sourceUrl,
          },
        ],
      ],
    ];
  }),
);

export const partyOrientations: Partial<Record<string, Classification>> =
  Object.fromEntries(
    Object.entries(partyOrientationHistory).map(([id, rules]) => [
      id,
      rules?.at(-1),
    ]),
  );

export function politicalOrientation(polls: Survey[], asOf: string) {
  const selected = latestPollsAt(polls, asOf);
  if (selected.length < 2) return undefined;
  const weighted = { left: 0, centre: 0, right: 0, unclassified: 0 };
  for (const poll of selected) {
    const total = poll.results.reduce((sum, row) => sum + row.share, 0);
    for (const row of poll.results) {
      const id = ballotOptionId(row, poll.fieldworkEnd);
      const electoralList = id ? electoralLists[id] : undefined;
      const rules = id ? partyOrientationHistory[id] : undefined;
      const classification = (
        rules ?? (electoralList ? [electoralList] : [])
      ).find(
        ({ validFrom, validThrough }) =>
          validFrom <= poll.fieldworkEnd &&
          (!validThrough || poll.fieldworkEnd <= validThrough),
      );
      const orientation = classification?.bloc ?? "unclassified";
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
