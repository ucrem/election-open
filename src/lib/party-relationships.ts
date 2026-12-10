import { z } from "zod";
import snapshot from "../../public/data/v1/it/party-relationships.json";

const unknown = z.strictObject({ status: z.literal("unknown") });
const fact = {
  status: z.literal("verified"),
  observedOn: z.iso.date(),
  value: z.string().min(1),
  source: z.url({ protocol: /^https$/ }),
};
const relationshipSchema = z.strictObject({
  ideology: z.union([
    unknown,
    z.strictObject({
      ...fact,
      kind: z.literal("declared-orientation"),
      position: z.literal("independent-progressive"),
      sourceTitle: z.string().min(1),
    }),
  ]),
  coalition: z.union([
    unknown,
    z.strictObject({ ...fact, kind: z.literal("political-cooperation") }),
  ]),
  group: z.union([
    unknown,
    z.strictObject({
      ...fact,
      kind: z.enum(["parliamentary-group", "mixed-group-component"]),
      chamber: z.enum(["chamber", "senate"]),
      legislature: z.number().int().positive(),
    }),
  ]),
  majority: z.union([
    unknown,
    z.strictObject({
      ...fact,
      kind: z.literal("confidence-support"),
      chamber: z.enum(["chamber", "senate"]),
      legislature: z.number().int().positive(),
    }),
  ]),
});

export const partyRelationships = z
  .strictObject({
    schemaVersion: z.literal(1),
    country: z.literal("IT"),
    checkedOn: z.iso.date(),
    parties: z.record(z.string().regex(/^it-ir-\d{2,4}$/), relationshipSchema),
  })
  .refine(({ checkedOn, parties }) =>
    Object.values(parties).every((party) =>
      Object.values(party).every(
        (fact) => fact.status === "unknown" || fact.observedOn <= checkedOn,
      ),
    ),
  )
  .parse(snapshot);

export function getPartyRelationships(id: string) {
  return partyRelationships.parties[id];
}
