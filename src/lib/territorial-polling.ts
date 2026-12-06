import { z } from "zod";
import snapshot from "../../public/data/v1/it/territorial-polls.json";
import { geography, type MapLevel } from "./geography";

const territorialPoll = z
  .strictObject({
    level: z.enum(["regions", "provinces"]),
    territoryId: z.number().int().positive(),
    pollster: z.string().min(1),
    commissioner: z.string().min(1),
    fieldworkStart: z.iso.date(),
    fieldworkEnd: z.iso.date(),
    sampleSize: z.number().int().positive(),
    scenario: z.enum(["standard", "unified-centrist-list"]),
    leader: z.strictObject({
      partyId: z.string().min(1).optional(),
      name: z.string().min(1),
      share: z.number().gt(0).max(100),
    }),
    archive: z
      .strictObject({
        documentId: z.number().int().positive(),
        pdfSha256: z.string().regex(/^[a-f0-9]{64}$/),
      })
      .optional(),
    sources: z
      .array(
        z.strictObject({
          publisher: z.string().min(1),
          url: z.url({ protocol: /^https$/ }),
        }),
      )
      .min(1),
  })
  .refine(
    ({ level, territoryId, fieldworkStart, fieldworkEnd }) =>
      fieldworkStart <= fieldworkEnd &&
      geography[level].some(({ id }) => id === territoryId),
    "Invalid dates or unknown polling territory",
  );

const data = z
  .strictObject({
    schemaVersion: z.literal(1),
    country: z.literal("IT"),
    contest: z.literal("general-election"),
    polls: z.array(territorialPoll),
  })
  .parse(snapshot);

type TerritorialPoll = z.infer<typeof territorialPoll>;

export const territorialPolling: Record<
  MapLevel,
  Map<number, TerritorialPoll>
> = {
  regions: new Map(),
  provinces: new Map(),
};

for (const poll of data.polls) {
  const areas = territorialPolling[poll.level];
  const previous = areas.get(poll.territoryId);
  if (!previous || poll.fieldworkEnd > previous.fieldworkEnd) {
    areas.set(poll.territoryId, poll);
  }
}
