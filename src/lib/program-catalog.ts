import { z } from "zod";

export const programTopics = [
  "health",
  "work",
  "tax",
  "energy",
  "school",
  "housing",
  "security",
  "institutions",
  "welfare",
  "foreign",
  "industry",
  "transport",
  "infrastructure",
  "migration",
] as const;
export const programScopes = [
  "party",
  "coalition",
  "government",
  "archive",
] as const;
export const partyProgramContests = [
  "it-next-politics",
  "it-territorial-policy",
  "it-politics-2018",
  "it-politics-2022",
  "it-historical-policy",
] as const;
export const programStatuses = [
  "announced",
  "developing",
  "unverified",
  "position",
  "proposal",
  "party_vote",
  "partial",
  "bill",
  "in_force",
  "implementation",
  "observed",
  "deposited",
  "historical",
] as const;
export const programSourceKinds = [
  "party",
  "parliament",
  "official_gazette",
  "government",
  "statistics",
  "archive",
  "reporting",
] as const;
export const governmentProgress = [
  "fulfilled",
  "in_progress",
  "no_action_found",
] as const;
export const governmentCommitmentStatuses = [
  ...governmentProgress,
  "not_delivered",
] as const;

const localized = (max: number) =>
  z.strictObject({
    it: z.string().trim().min(1).max(max),
    en: z.string().trim().min(1).max(max),
  });

export const programSlug = z
  .string()
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const programSourceUrl = z.url().refine((value) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password;
});

const programEvidenceSchema = z.strictObject({
  date: z.iso.date().optional(),
  label: z.string().trim().min(1).max(170),
  url: programSourceUrl,
  kind: z.enum(programSourceKinds),
  locator: z.string().trim().min(1).max(160).optional(),
  detail: localized(800).optional(),
});

export const programRecordSchema = z
  .strictObject({
    id: programSlug,
    scope: z.enum(programScopes),
    contest: z.enum([...partyProgramContests, "it-legislature-19"]),
    actor: programSlug,
    actorName: z.string().trim().min(1).max(200),
    partyIds: z
      .array(z.string().regex(/^it-ir-\d{2,4}$/))
      .max(15)
      .default([]),
    topics: z.array(z.enum(programTopics)).max(programTopics.length),
    status: z.enum(programStatuses),
    title: localized(200),
    summary: localized(1200),
    date: z.iso.date().optional(),
    checkedOn: z.iso.date(),
    sources: z.array(programEvidenceSchema).min(1).max(25),
    discussion: z
      .strictObject({
        positions: z
          .array(
            z.strictObject({
              proponent: z.string().trim().min(1).max(160),
              proposal: localized(800),
              source: programEvidenceSchema,
            }),
          )
          .min(1)
          .max(10),
        outcome: localized(800),
      })
      .optional(),
    commitment: z
      .strictObject({
        chapter: z.number().int().min(1).max(15),
        progress: z.enum(governmentCommitmentStatuses),
        pledge: localized(800),
        remaining: localized(800).optional(),
        temporary: localized(800).optional(),
      })
      .optional(),
    electoralLinks: z
      .array(
        z.strictObject({
          actorName: z.string().min(1).max(120),
          label: localized(120),
        }),
      )
      .max(30)
      .optional(),
  })
  .superRefine((item, ctx) => {
    const contest =
      item.scope === "archive"
        ? "it-politics-2022"
        : item.scope === "government"
          ? "it-legislature-19"
          : "it-next-politics";
    if (
      item.contest !== contest &&
      !(
        item.scope === "party" &&
        item.contest !== "it-legislature-19" &&
        partyProgramContests.includes(item.contest)
      )
    )
      ctx.addIssue({
        code: "custom",
        path: ["contest"],
        message: "The contest must match the record scope",
      });
    if (new Set(item.topics).size !== item.topics.length)
      ctx.addIssue({
        code: "custom",
        path: ["topics"],
        message: "Duplicate topics",
      });
    if (item.commitment && item.scope !== "government")
      ctx.addIssue({
        code: "custom",
        path: ["commitment"],
        message: "Commitment tracking is only available for government records",
      });
    if (item.date && item.date > item.checkedOn)
      ctx.addIssue({
        code: "custom",
        path: ["checkedOn"],
        message: "The verification date cannot precede publication",
      });
  });

export const programCatalogSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    country: z.literal("IT"),
    records: z.array(programRecordSchema),
  })
  .refine(
    ({ records }) =>
      new Set(records.map(({ id }) => id)).size === records.length,
    {
      message: "Duplicate program record IDs",
    },
  );

export const revisionStatus = z.enum(["draft", "verified", "published"]);
export const programRevisionSchema = z.strictObject({
  record: programRecordSchema,
  revision: z.number().int().positive(),
  status: revisionStatus,
  updatedAt: z.string(),
});

export const programSignalSchema = z.strictObject({
  id: programSlug,
  label: z.string(),
  url: programSourceUrl,
  status: z.enum(["changed", "unavailable"]),
  checkedAt: z.string(),
  detail: z.string(),
});

export type ProgramRecord = z.infer<typeof programRecordSchema>;
export type ProgramCatalog = z.infer<typeof programCatalogSchema>;
export type ProgramScope = ProgramRecord["scope"];
export type ProgramStatus = ProgramRecord["status"];
export type ProgramTopic = ProgramRecord["topics"][number];

export function programActorKey(record: ProgramRecord) {
  return record.scope === "party" && record.partyIds.length === 1
    ? (record.partyIds[0] ?? record.actor)
    : record.actor;
}
export type ProgramRevision = z.infer<typeof programRevisionSchema>;
export type ProgramSignal = z.infer<typeof programSignalSchema>;
export const programCatalogPath = "/data/v1/it/programs.json";
