import { z } from "zod";
import snapshot from "../../public/data/v1/it/party-details.json";
import { getPartyRelationships } from "./party-relationships";

const sourceUrl = z.url({ protocol: /^https$/ });
const officeFields = {
  city: z.string().min(1),
  address: z.string().min(1).optional(),
};

const alignmentPosition = z.enum([
  "left",
  "centre-left",
  "independent-progressive",
  "centre",
  "centre-right",
  "right",
  "cross-spectrum",
]);
const alignmentSource = { sourceUrl, sourceTitle: z.string().min(1) };
const alignmentSchema = z.strictObject({
  position: alignmentPosition,
  ...alignmentSource,
  historical: z.literal(true).optional(),
});

const partyDetailsSchema = z.strictObject({
  websiteUrl: sourceUrl.optional(),
  websiteArchiveUrl: sourceUrl.optional(),
  office: z
    .union([
      z.strictObject({ ...officeFields, sourceUrl }),
      z.strictObject({
        ...officeFields,
        statutePage: z.number().int().positive(),
      }),
    ])
    .optional(),
  leadership: z
    .strictObject({
      names: z.array(z.string().min(1)).min(1),
      role: z.enum([
        "president",
        "national-president",
        "national-coordinator",
        "secretary",
        "acting-secretary",
        "national-secretary",
        "national-secretary-f",
        "federal-secretary",
        "federal-commissioner",
        "legal-representative",
        "general-secretary",
        "political-secretary",
        "political-secretary-f",
        "national-secretariat",
        "national-spokespeople",
        "co-spokespeople",
        "chair",
        "leader",
      ]),
      sourceUrl,
    })
    .optional(),
  alignment: alignmentSchema.optional(),
  previousAlignment: alignmentSchema.optional(),
  alignmentReview: z
    .discriminatedUnion("status", [
      z.strictObject({
        validFrom: z.iso.date(),
        status: z.literal("classified"),
      }),
      z.strictObject({
        validFrom: z.iso.date(),
        status: z.literal("unclassified"),
        ...alignmentSource,
      }),
    ])
    .optional(),
});

const { parties } = z
  .strictObject({
    schemaVersion: z.literal(1),
    checkedOn: z.iso.date(),
    parties: z.record(z.string().regex(/^it-ir-\d{2,4}$/), partyDetailsSchema),
  })
  .parse(snapshot);

export function getPartyDetails(id: string, statuteUrl: string) {
  const { websiteUrl, websiteArchiveUrl, office, leadership } =
    parties[id] ?? {};
  return {
    websiteUrl,
    websiteArchiveUrl,
    office: office && {
      city: office.city,
      address: office.address,
      fromRegisteredStatute: "statutePage" in office,
      sourceUrl:
        "statutePage" in office
          ? `${statuteUrl}#page=${office.statutePage}`
          : office.sourceUrl,
    },
    leadership,
    alignment: getPartyAlignment(id),
    alignmentReview: getPartyAlignmentReview(id),
    relationships: getPartyRelationships(id),
  };
}

export type PartyDetails = ReturnType<typeof getPartyDetails>;

export function getPartyAlignmentReview(id: string) {
  const party = parties[id];
  const review = party?.alignmentReview;
  if (!review || review.status === "unclassified") return review;
  if (!party.alignment) return undefined;
  return { ...review, ...party.alignment };
}

export function getPartyAlignment(
  id: string,
  date?: string,
): z.infer<typeof partyDetailsSchema>["alignment"] {
  const party = parties[id];
  const review = party?.alignmentReview;
  if (date && review && date < review.validFrom) return party.previousAlignment;
  if (review?.status === "unclassified") return undefined;
  const alignment = party?.alignment;
  const orientation = getPartyRelationships(id)?.ideology;
  if (alignment || orientation?.status !== "verified") return alignment;
  return {
    position: orientation.position,
    sourceUrl: orientation.source,
    sourceTitle: orientation.sourceTitle,
  };
}
