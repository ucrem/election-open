import { z } from "zod";
import data from "../../data/it/political-orientation-v2.json";
import { normalizeLabel } from "./electoral-lists";
import {
  politicalMacroareaIds,
  type PoliticalMacroarea,
} from "./political-macroareas";

const evidenceType = z.enum([
  "expert-survey",
  "independent-study",
  "independent-report",
  "institutional",
  "party-source",
]);
const isoDate = z.iso.date();
const fact = z.strictObject({
  text: z.strictObject({
    it: z.string().min(1),
    en: z.string().min(1).nullable(),
  }),
  source: z.string().min(1),
  observedOn: isoDate.nullable(),
});
const attribution = z.strictObject({
  macroarea: z.enum(politicalMacroareaIds),
  family: z.string().min(1),
  sources: z.array(z.string().min(1)).min(1),
  evidenceTypes: z.array(evidenceType).min(1),
  validity: z.strictObject({
    from: isoDate.nullable(),
    through: isoDate.nullable(),
    basis: z.enum([
      "reconstruction",
      "documented-event",
      "observation-window",
      "undated",
    ]),
    scope: z.enum(["national", "regional"]),
  }),
  status: z.enum(["supported", "qualified", "indeterminate"]),
  methodVersion: z.string().min(1),
});
const registry = z.strictObject({
  schemaVersion: z.literal(1),
  methodVersion: z.string().min(1),
  reviewedOn: isoDate,
  introducedOn: isoDate.nullable(),
  reconstructionFrom: isoDate,
  sources: z.record(
    z.string(),
    z.strictObject({
      title: z.string().min(1),
      url: z.url({ protocol: /^https$/ }),
      kind: evidenceType,
      publishedOn: isoDate.nullable(),
      observation: z
        .strictObject({
          fromYear: z.number().int(),
          throughYear: z.number().int(),
        })
        .nullable(),
    }),
  ),
  subjects: z.record(
    z.string(),
    z.strictObject({
      name: z.string().min(1),
      kind: z.enum(["party", "political-subject", "joint-list", "coalition"]),
      aliases: z.array(z.string().regex(/^[A-Z0-9]+$/)),
      attributions: z.array(attribution).min(1),
      ches2024Unit: z.number().int().positive().optional(),
      declaration: fact.optional(),
      electoralAlignment: fact.optional(),
    }),
  ),
});

export const orientationRegister = registry.parse(data);
export type OrientationAttribution = z.infer<typeof attribution>;
type SubjectKind = z.infer<typeof registry>["subjects"][string]["kind"];
const aliases = new Map<string, string>();
for (const [id, subject] of Object.entries(orientationRegister.subjects)) {
  for (const alias of subject.aliases) {
    if (subject.kind === "coalition" || aliases.has(alias)) {
      throw new Error(`Invalid orientation alias ${alias} for ${id}`);
    }
    aliases.set(alias, id);
  }
  let previousEnd: string | null | undefined;
  for (const entry of subject.attributions) {
    const { from, through, basis } = entry.validity;
    const kinds = new Set<z.infer<typeof evidenceType> | undefined>(
      entry.sources.map((key) => orientationRegister.sources[key]?.kind),
    );
    if (
      entry.methodVersion !== orientationRegister.methodVersion ||
      kinds.has(undefined) ||
      kinds.size !== entry.evidenceTypes.length ||
      entry.evidenceTypes.some((kind) => !kinds.has(kind)) ||
      (entry.macroarea === "unclassified") !==
        (entry.status === "indeterminate") ||
      (from && through && from > through) ||
      (basis === "undated" && (from || through)) ||
      (previousEnd !== undefined &&
        (!previousEnd || !from || from <= previousEnd))
    ) {
      throw new Error(`Invalid orientation attribution for ${id}`);
    }
    previousEnd = through;
  }
  for (const item of [subject.declaration, subject.electoralAlignment]) {
    if (item && !orientationRegister.sources[item.source]) {
      throw new Error(`Missing source for ${id}`);
    }
  }
}

export function orientationSubject(id: string) {
  return orientationRegister.subjects[id];
}

export function orientationAt(
  id: string | undefined,
  date: string,
  kind?: SubjectKind,
) {
  const subject = id ? orientationSubject(id) : undefined;
  if (!subject || (kind && kind !== subject.kind)) return undefined;
  return subject.attributions.find(
    ({ validity: { from, through } }) =>
      (!from || from <= date) && (!through || date <= through),
  );
}

export function orientationBallotId(row: { partyId?: string; label: string }) {
  const id = row.partyId ?? aliases.get(normalizeLabel(row.label));
  return id && orientationSubject(id)?.kind !== "coalition" ? id : undefined;
}

export function nationalMacroarea(entry: OrientationAttribution | undefined) {
  return entry?.validity.scope === "national"
    ? entry.macroarea
    : "unclassified";
}

export function politicalMacroarea(
  id: string | undefined,
  date = orientationRegister.reviewedOn,
  kind?: Exclude<SubjectKind, "coalition">,
): PoliticalMacroarea {
  if (id && orientationSubject(id)?.kind === "coalition") return "unclassified";
  return nationalMacroarea(orientationAt(id, date, kind));
}

export const politicalSubjects = Object.fromEntries(
  Object.entries(orientationRegister.subjects).filter(
    ([, subject]) => subject.kind !== "coalition",
  ),
);

export const currentPoliticalMacroareas: Readonly<
  Record<string, PoliticalMacroarea | undefined>
> = Object.fromEntries(
  Object.keys(politicalSubjects).map((id) => [id, politicalMacroarea(id)]),
);

export const politicalOrientationPath =
  "/data/v1/it/political-orientation.json";
