import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";
import catalog from "../../data/it/poll-source-catalog.json";
import { pollDatabase } from "./admin-poll-database";
import { sourceSurveySchema, surveySchema } from "./party-polling";

const key = z.string().regex(/^[a-z0-9-]+$/);
const time = z.iso.datetime({ offset: true });
const url = z.url({ protocol: /^https$/ });
const percentage = z.number().min(0).max(100);
const shares = z.array(z.object({ label: z.string(), share: percentage }));

const sourceWorkspaceSchema = z.object({
  checks: z.array(
    z.object({ source: key, checkedAt: time, error: z.string().nullable() }),
  ),
  archive: z.object({
    checkedAt: time.nullable(),
    latestDepositOn: z.iso.date().nullable(),
    complete: z.boolean().nullable(),
    newDepositIds: z.array(z.number().int().positive()).optional(),
  }),
  waves: z.array(
    z.object({
      series: key,
      surveyDate: z.iso.date(),
      publications: z
        .array(
          z.object({
            source: key,
            firstSeenAt: time,
            title: z.string(),
            url,
            publishedAt: time.optional(),
            publishedOn: z.iso.date().optional(),
            evidence: z.array(url),
            references: z
              .array(z.object({ label: z.string().min(1), url }))
              .optional(),
            verificationNote: z.string().min(1).optional(),
            evidenceDeposit: z.number().int().positive().optional(),
            scenarioComparison: z
              .object({
                headers: z.tuple([z.string().min(1), z.string().min(1)]),
                results: z
                  .array(
                    z.object({
                      label: z.string().min(1),
                      shares: z.tuple([percentage, percentage]),
                    }),
                  )
                  .min(1),
                turnout: z.tuple([percentage, percentage]).optional(),
              })
              .optional(),
            fieldworkStart: z.iso.date().optional(),
            fieldworkEnd: z.iso.date().optional(),
            sampleSize: z.number().int().positive().optional(),
            mode: z.string().optional(),
            results: shares.optional(),
            coalitionSubtotals: shares.optional(),
            nonExpressedShare: percentage.optional(),
            nonExpressedKind: z.literal("undecided-and-abstention").optional(),
            transcription: z
              .enum(["verified", "needs-review", "partial"])
              .optional(),
          }),
        )
        .min(1),
      deposits: z.array(
        z.object({ id: z.number().int().positive(), published: z.boolean() }),
      ),
    }),
  ),
});

type Workspace = z.infer<typeof sourceWorkspaceSchema>;
type Wave = Workspace["waves"][number];
type Publication = Wave["publications"][number];
const approvedSchema = z.array(sourceSurveySchema);
const officialSchema = z.object({
  current: z.object({ polls: z.array(surveySchema) }),
  history: z.object({ polls: z.array(surveySchema) }),
  additions: z.array(surveySchema),
});
const historicalChecksSchema = z.record(
  z.string(),
  z.object({ checkedAt: time, complete: z.boolean() }),
);
const seriesById = new Map(catalog.series.map((series) => [series.id, series]));

export type PollSourcesWorkspace = Omit<Workspace, "waves"> & {
  waves: Array<
    Wave & {
      validationKey?: string;
      validationSource?: string;
      validatedAt?: string;
      approvedPoll?: z.infer<typeof sourceSurveySchema>;
      archivedPoll?: z.infer<typeof surveySchema>;
    }
  >;
  historicalChecks: z.infer<typeof historicalChecksSchema>;
};

export type DepositSourceLink = {
  documentId: number;
  series: string;
  surveyDate: string;
  state: "validated" | "ready" | "incomplete";
  quoteCount?: number;
};

async function sourceWorkspace() {
  const { data, error } = await pollDatabase().rpc("admin_poll_sources");
  if (error)
    throw new Error("Could not read the poll source workspace", {
      cause: error,
    });
  return sourceWorkspaceSchema.parse(data);
}

export async function validatedSourcePolls() {
  const { data, error } = await pollDatabase().rpc("validated_source_polls");
  if (error)
    throw new Error("Could not read validated source polls", { cause: error });
  return approvedSchema.parse(data);
}

export async function adminDepositSources(documentIds: Iterable<number>) {
  const ids = new Set(documentIds);
  if (!ids.size) return [];

  const [workspace, validated] = await Promise.all([
    sourceWorkspace(),
    validatedSourcePolls(),
  ]);
  const approvals = Map.groupBy(
    validated.flatMap(({ fieldworkEnd, results, sourcePublication }) =>
      sourcePublication.depositId === undefined
        ? []
        : [
            {
              documentId: sourcePublication.depositId,
              series: sourcePublication.series,
              surveyDate: fieldworkEnd,
              state: "validated" as const,
              quoteCount: results.length,
            },
          ],
    ),
    ({ documentId }) => documentId,
  );
  const matches = Map.groupBy(
    workspace.waves.flatMap((wave) =>
      wave.deposits.map(({ id }) => ({ id, wave })),
    ),
    ({ id }) => id,
  );
  return Array.from(ids).flatMap((documentId): DepositSourceLink[] => {
    const approved = approvals.get(documentId) ?? [];
    const records = matches.get(documentId) ?? [];
    if (approved.length > 1 || records.length > 1) return [];

    const wave = records[0]?.wave;
    if (wave && wave.deposits.length !== 1) return [];
    if (approved[0]) {
      if (
        wave &&
        (wave.series !== approved[0].series ||
          wave.surveyDate !== approved[0].surveyDate)
      )
        return [];
      return approved;
    }
    const candidate =
      wave && !wave.deposits[0].published ? sourceCandidate(wave) : null;
    return wave
      ? [
          {
            documentId,
            series: wave.series,
            surveyDate: wave.surveyDate,
            state: candidate ? "ready" : "incomplete",
            quoteCount: candidate?.publication.results?.length,
          },
        ]
      : [];
  });
}

function comparePublications(a: Publication, b: Publication) {
  const date = (item: Publication) =>
    item.publishedOn ??
    item.publishedAt?.slice(0, 10) ??
    item.firstSeenAt.slice(0, 10);
  return (
    date(a).localeCompare(date(b)) ||
    (a.publishedAt ? Date.parse(a.publishedAt) : Number.MAX_SAFE_INTEGER) -
      (b.publishedAt ? Date.parse(b.publishedAt) : Number.MAX_SAFE_INTEGER) ||
    Date.parse(a.firstSeenAt) - Date.parse(b.firstSeenAt)
  );
}

function sourceCandidate(wave: Wave) {
  const series = seriesById.get(wave.series);
  if (!series) return null;
  for (const publication of wave.publications.toSorted(comparePublications)) {
    const candidate = sourceCandidateFromPublication(wave, series, publication);
    if (candidate) return candidate;
  }
  return null;
}

function sourceCandidateFromPublication(
  wave: Wave,
  series: (typeof catalog.series)[number],
  publication: Publication,
) {
  if (
    publication.transcription === "partial" ||
    publication.fieldworkEnd !== wave.surveyDate ||
    (publication.evidenceDeposit !== undefined &&
      (wave.deposits.length !== 1 ||
        wave.deposits[0].id !== publication.evidenceDeposit))
  )
    return null;

  const poll = {
    title: publication.title,
    pollster: series.institute,
    commissioner: series.edition,
    mode: publication.mode,
    sampleSize: publication.sampleSize,
    questionType:
      wave.series === "swg-la7-national"
        ? "party-vote-in-coalition-scenario"
        : "party-vote",
    fieldworkStart: publication.fieldworkStart,
    fieldworkEnd: publication.fieldworkEnd,
    publishedAt:
      publication.publishedOn ?? publication.publishedAt?.slice(0, 10),
    nonExpressedShare: publication.nonExpressedShare ?? null,
    nonExpressedKind: publication.nonExpressedKind,
    averagePolicy: "eligible",
    publicationUrl: publication.url,
    results: publication.results,
  };
  const check = sourceSurveySchema.safeParse({
    ...poll,
    documentId: -1,
    sourcePublication: {
      series: wave.series,
      channel: publication.source,
      validatedAt: publication.firstSeenAt,
    },
  });
  if (!check.success) return null;
  const validationKey = createHash("sha256")
    .update(JSON.stringify(publication))
    .digest("hex");
  return { publication, poll, validationKey };
}

export async function adminPollSources(): Promise<PollSourcesWorkspace> {
  const [workspace, validated, history, published] = await Promise.all([
    sourceWorkspace(),
    validatedSourcePolls(),
    pollDatabase().rpc("admin_poll_source_history_checks"),
    pollDatabase().rpc("published_polling_data"),
  ]);
  if (history.error)
    throw new Error("Could not read the archive searches", {
      cause: history.error,
    });
  if (published.error)
    throw new Error("Could not read the published official polls", {
      cause: published.error,
    });
  const archive = officialSchema.parse(published.data);
  const officialPolls = new Map(
    [
      ...archive.history.polls,
      ...archive.current.polls,
      ...archive.additions,
    ].map((poll) => [poll.documentId, poll]),
  );
  const approvals = new Map(
    validated.map((poll) => [
      `${poll.sourcePublication.series}:${poll.fieldworkEnd}`,
      poll,
    ]),
  );
  return {
    ...workspace,
    historicalChecks: historicalChecksSchema.parse(history.data),
    waves: workspace.waves.map((wave) => {
      const candidate = sourceCandidate(wave);
      const approval = approvals.get(`${wave.series}:${wave.surveyDate}`);
      return {
        ...wave,
        validationKey: candidate?.validationKey,
        validationSource: candidate?.publication.source,
        validatedAt: approval?.sourcePublication.validatedAt,
        approvedPoll: approval,
        archivedPoll:
          wave.deposits.length === 1 && wave.deposits[0].published
            ? officialPolls.get(wave.deposits[0].id)
            : undefined,
      };
    }),
  };
}

export const sourceWaveSchema = z.strictObject({
  series: key.refine((value) => seriesById.has(value)),
  surveyDate: z.iso.date(),
});
export const sourceValidationSchema = sourceWaveSchema.extend({
  validationKey: z.string().regex(/^[a-f0-9]{64}$/),
});

export const sourceRevocationSchema = sourceWaveSchema.extend({
  validatedAt: time,
  reason: z.string().trim().min(1).max(500),
});

export async function validateSourcePoll(
  input: z.infer<typeof sourceValidationSchema>,
  actor: string,
) {
  const workspace = await sourceWorkspace();
  const wave = workspace.waves.find(
    ({ series, surveyDate }) =>
      series === input.series && surveyDate === input.surveyDate,
  );
  const candidate = wave && sourceCandidate(wave);
  if (!candidate || candidate.validationKey !== input.validationKey)
    return false;
  const { data, error } = await pollDatabase().rpc("validate_poll_source", {
    p_series: input.series,
    p_survey_date: input.surveyDate,
    p_publication: candidate.publication,
    p_poll: candidate.poll,
    p_actor: actor,
  });
  if (error)
    throw new Error("Could not validate source poll", { cause: error });
  return data === true;
}

export async function revokeSourcePoll(
  input: z.infer<typeof sourceRevocationSchema>,
  actor: string,
) {
  const { data, error } = await pollDatabase().rpc("revoke_poll_source", {
    p_series: input.series,
    p_survey_date: input.surveyDate,
    p_validated_at: input.validatedAt,
    p_reason: input.reason,
    p_actor: actor,
  });
  if (error)
    throw new Error("Could not revoke source poll approval", { cause: error });
  return data === true;
}
