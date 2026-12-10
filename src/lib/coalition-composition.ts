import { z } from "zod";
import { normalizeLabel } from "./electoral-lists";
import { pollText } from "./poll-text";

export const coalitionCompositionSchema = z.strictObject({
  source: z.url({ protocol: /^https$/ }),
  centreLeft: z.array(pollText).min(1),
  centreRight: z.array(pollText).min(1),
});

export type CoalitionComposition = z.infer<typeof coalitionCompositionSchema>;

export function compositionFitsBallot(
  composition: CoalitionComposition,
  rows: { label: string }[],
) {
  const available = new Set(rows.map(({ label }) => normalizeLabel(label)));
  const assigned = [...composition.centreLeft, ...composition.centreRight].map(
    normalizeLabel,
  );
  return (
    available.size === rows.length &&
    new Set(assigned).size === assigned.length &&
    assigned.every((label) => label && available.has(label))
  );
}

export const coalitionReviewSchema = z.strictObject({
  documentId: z
    .number()
    .int()
    .refine((value) => value !== 0),
  publishedAt: z.iso.date(),
  composition: coalitionCompositionSchema,
  ballotHash: z.hash("sha256").optional(),
});
