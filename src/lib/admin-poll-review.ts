import "server-only";

import {
  mkdtemp,
  readFile as readAcquisitionReport,
  rm,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import {
  pollAcquisitionReportSchema,
  type PollDiscoveryOutcome,
} from "./poll-acquisition-status";

import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { headers } from "next/headers";
import { z } from "zod";
import { pollDatabase, pollReviewEnabled } from "@/lib/admin-poll-database";
import {
  adminDepositSources,
  type DepositSourceLink,
} from "@/lib/admin-poll-sources";
import { adminConnection, localAdminEnvironment } from "@/lib/admin-session";
import { coalitionCompositionSchema } from "@/lib/coalition-composition";
import {
  pollsNeedingCoalitionReview,
  prepareSelectedPollPublication,
  readStoredPublication,
  sitePublicationPaused,
} from "@/lib/site-publication";
import { pollingSchema, surveySchema } from "@/lib/party-polling";
import { applyPollRectifications } from "@/lib/poll-rectifications";
import { pollCommissioner, pollText } from "@/lib/poll-text";

export { pollDatabase, pollReviewEnabled } from "@/lib/admin-poll-database";

const transcriptionSchema = z.strictObject({
  page: z.number().int().positive(),
  question: z.string().min(1),
  nonExpressedLabel: z.string().min(1).optional(),
});

const reviewPollSchema = surveySchema.safeExtend({
  transcription: transcriptionSchema.optional(),
});

export type ReviewPoll = z.infer<typeof reviewPollSchema>;

const pollKindSchema = z.enum(["standard", "scenarios", "unclassified"]);
export type PollKind = z.infer<typeof pollKindSchema>;

const reviewSchema = z
  .strictObject({
    checkedAt: z.iso.datetime({ offset: true }).nullable(),
    discoveryThrough: z.iso.date().optional(),
    generalCheckedAt: z.iso.datetime({ offset: true }).nullable().optional(),
    sourceArchiveCheck: z
      .object({
        checkedAt: z.iso.datetime({ offset: true }),
        latestDepositOn: z.iso.date().nullable(),
        complete: z.boolean(),
      })
      .optional(),
    sourceHistoricalChecks: z
      .record(
        z.string(),
        z.object({
          checkedAt: z.iso.datetime({ offset: true }),
          complete: z.boolean(),
        }),
      )
      .optional(),
    since: z.iso.date().nullable(),
    latestDepositOn: z.iso.date().nullish(),
    sourceUrl: pollingSchema.shape.sourceUrl,
    complete: z.boolean(),
    polls: z.array(reviewPollSchema),
    deposits: z.array(
      z.strictObject({
        documentId: z.number().int().positive(),
        title: pollText,
        pollster: pollText,
        commissioner: pollCommissioner,
        publishedAt: z.iso.date().nullable(),
        pdfSha256: z.string().regex(/^[a-f0-9]{64}$/),
        sourceSeries: z
          .string()
          .regex(/^[a-z0-9-]+$/)
          .optional(),
        fieldworkEnd: z.iso.date().optional(),
        pollKind: pollKindSchema.optional(),
        origin: z.literal("manual").optional(),
        importedAt: z.iso.datetime({ offset: true }).optional(),
      }),
    ),
    unavailable: z.array(
      z.strictObject({
        submittedAt: z.iso.date(),
        pollster: pollText,
        commissioner: pollCommissioner,
        reason: z.string(),
      }),
    ),
    warnings: z.array(z.string()),
  })
  .transform((review) => ({
    ...review,
    checkedAt:
      review.generalCheckedAt === undefined
        ? review.checkedAt
        : review.generalCheckedAt,
  }));

export type PollReview = z.infer<typeof reviewSchema>;

export const manualDraftSchema = z.strictObject({
  documentId: z
    .string()
    .regex(/^[1-9]\d{0,14}$/)
    .transform(Number),
  title: z.string().trim().min(1).max(400),
  pollster: z.string().trim().min(1).max(200),
  commissioner: z.string().trim().min(1).max(200),
  publishedAt: z.iso.date(),
});

export async function addManualPollDraft(
  draft: z.infer<typeof manualDraftSchema>,
  pdf: Buffer,
  actor: string,
) {
  const { data, error } = await pollDatabase().rpc("add_admin_poll_draft", {
    p_deposit: {
      ...draft,
      pollKind: await classifyImportedPdf(pdf),
      pdfSha256: createHash("sha256").update(pdf).digest("hex"),
      importedAt: new Date().toISOString(),
    },
    p_pdf_base64: pdf.toString("base64"),
    p_actor: actor,
  });
  if (error)
    throw new Error("Could not save the local draft PDF", { cause: error });
  return data === true;
}

const pollDecisionSchema = z.strictObject({
  documentId: z.number().int().positive(),
  pdfSha256: z.string().regex(/^[a-f0-9]{64}$/),
  decision: z.enum(["approved", "discarded"]),
  decidedAt: z.iso.datetime({ offset: true }),
});

export const pollDecisionChangeSchema = pollDecisionSchema
  .omit({ decidedAt: true })
  .extend({
    previousDecidedAt: z.iso.datetime({ offset: true }).nullable(),
  });

export type PollDecision = z.infer<typeof pollDecisionSchema>;
export type PollDecisionChange = z.infer<typeof pollDecisionChangeSchema>;

const extractionSourceSchema = z.strictObject({
  documentId: z.number().int().positive(),
  pdfSha256: z.string().regex(/^[a-f0-9]{64}$/),
  sourcePage: z.number().int().positive(),
  origin: z.enum(["pdf", "manual"]).optional(),
  dataVersion: z.uuid().optional(),
});

const scenarioShareSchema = z.strictObject({
  label: z.string().min(1),
  share: z.number().min(0).max(100),
});

const nationalVoteExtractionSchema = z.discriminatedUnion("status", [
  extractionSourceSchema.extend({
    status: z.literal("ready"),
    averagePolicy: z.enum(["eligible", "requires-review", "excluded"]),
    poll: surveySchema,
    question: z.string().min(1),
    nonExpressedLabel: z.string().min(1).optional(),
    note: z.string().min(1).optional(),
  }),
  extractionSourceSchema.extend({
    status: z.literal("duplicate"),
    duplicateOf: z.number().int().positive(),
    note: z.string().min(1),
  }),
  extractionSourceSchema.extend({
    status: z.literal("scenarios"),
    question: z.string().min(1),
    note: z.string().min(1),
    scenarios: z
      .array(
        z.strictObject({
          title: z.string().min(1),
          sourcePage: z.number().int().positive(),
          results: z.array(scenarioShareSchema).min(1),
          subtotals: z.array(scenarioShareSchema).min(1),
          nonExpressed: scenarioShareSchema.optional(),
        }),
      )
      .min(2),
  }),
  extractionSourceSchema.partial({ sourcePage: true }).extend({
    status: z.literal("incomplete"),
    question: z.string().min(1),
    note: z.string().min(1),
    results: z.array(
      z.strictObject({
        label: z.string().min(1),
        share: z.number().min(0).max(100).nullable(),
        partyId: z.string().optional(),
      }),
    ),
  }),
]);

export type NationalVoteExtraction = z.infer<
  typeof nationalVoteExtractionSchema
>;
export type ScenarioExtraction = Extract<
  NationalVoteExtraction,
  { status: "scenarios" }
>;

export const pollDocumentSchema = z.strictObject({
  documentId: z.number().int().positive(),
  pdfSha256: z.string().regex(/^[a-f0-9]{64}$/),
});

export const pollArchiveRequestSchema = pollDocumentSchema.extend({
  dataVersion: z.uuid().optional(),
  confirmed: z.boolean().optional(),
  publish: z.boolean().optional(),
  coalitionComposition: coalitionCompositionSchema.optional(),
});

export const pollPreparationSchema = pollDocumentSchema.extend({
  previousDataVersion: z.uuid().optional(),
  sourcePage: z.number().int().positive(),
  question: z.string().trim().min(1).max(2000),
  fieldworkStart: z.iso.date(),
  fieldworkEnd: z.iso.date(),
  publishedAt: z.iso.date(),
  sampleSize: z.number().int().positive(),
  mode: z.string().trim().min(1).max(120),
  nonExpressedShare: z.number().min(0).max(100).nullable(),
  nonExpressedBase: z.literal("intending-to-vote").optional(),
  sampleBasis: z.enum(["independent", "unverified", "excluded"]),
  note: z.string().trim().min(1).max(1000).optional(),
  results: z
    .array(
      surveySchema.shape.results.element.extend({
        label: z.string().trim().min(1).max(250),
      }),
    )
    .min(2)
    .max(100),
});

const pollArchiveResultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("archived") }),
  z.object({ status: z.literal("already-archived") }),
  z.object({ status: z.literal("not-ready") }),
  z.object({
    status: z.enum([
      "published",
      "publication-unavailable",
      "publication-blocked",
      "coalition-review-required",
      "invalid-coalition-review",
      "pointer-changed",
    ]),
  }),
  z.object({
    status: z.literal("duplicate"),
    duplicateOf: z.number().int().positive(),
  }),
]);

export type PollArchiveRequest = z.infer<typeof pollArchiveRequestSchema>;
export type PollDocument = z.infer<typeof pollDocumentSchema>;
export type PollPreparation = z.infer<typeof pollPreparationSchema>;
export type PollArchiveResult = z.infer<typeof pollArchiveResultSchema>;

const databaseSchema = z.strictObject({
  current: pollingSchema,
  history: pollingSchema,
  review: reviewSchema.nullish().transform((review) => review ?? null),
  decisions: z.array(pollDecisionSchema),
  extractions: z.array(nationalVoteExtractionSchema),
  archivedDocumentIds: z.array(z.number().int().positive()),
  archivedScenarioDocumentIds: z.array(z.number().int().positive()),
  extractionJobs: z.array(
    pollDocumentSchema.extend({
      status: z.enum(["queued", "running", "completed", "failed", "cancelled"]),
      result: nationalVoteExtractionSchema.nullable(),
    }),
  ),
});

type PollWorkspace = z.infer<typeof databaseSchema>;
export type PollExtractionJob = PollWorkspace["extractionJobs"][number];
export type AdminPollData = PollWorkspace & {
  publishOnline: boolean;
  publishedDocumentIds: number[];
  coalitionReviewRequiredIds: number[];
  sourceLinks: DepositSourceLink[];
  archive: PollWorkspace["history"];
  scenarioArchive: {
    title: string;
    pollster: string;
    publishedAt: string | null;
    extraction: ScenarioExtraction;
  }[];
};

function archivedPolls(data: PollWorkspace) {
  const archived = new Set(data.archivedDocumentIds);
  const scenarios = new Set(
    data.review?.deposits
      .filter(({ pollKind }) => pollKind === "scenarios")
      .map(({ documentId }) => documentId),
  );
  return data.extractions.flatMap((entry) =>
    entry.status === "ready" &&
    archived.has(entry.documentId) &&
    !scenarios.has(entry.documentId)
      ? [{ poll: entry.poll, averagePolicy: entry.averagePolicy }]
      : [],
  );
}

export async function adminPollData({
  includeSourceLinks = true,
}: { includeSourceLinks?: boolean } = {}): Promise<AdminPollData> {
  const { data, error } = await pollDatabase().rpc(
    "admin_poll_workspace_with_jobs",
  );
  if (error)
    throw new Error("Could not read the local survey database", {
      cause: error,
    });
  const workspace = databaseSchema.parse(data);
  const publishOnline = process.env.VERCEL_ENV === "production";
  const active =
    includeSourceLinks && publishOnline ? await readStoredPublication() : null;
  const publishedDocumentIds =
    active?.history.polls.map(
      (poll) => poll.sourcePublication?.depositId ?? poll.documentId,
    ) ?? [];
  const publicIds = new Set(publishedDocumentIds);
  const coalitionReviewRequiredIds = active
    ? await pollsNeedingCoalitionReview(
        active,
        workspace.extractions.flatMap((entry) =>
          entry.status === "ready" && !publicIds.has(entry.documentId)
            ? [{ ...entry.poll, averagePolicy: entry.averagePolicy }]
            : [],
        ),
      )
    : [];
  const { current, history } = workspace;
  const polls = Array.from(
    new Map(
      [
        ...archivedPolls(workspace).map(({ poll }) => poll),
        ...history.polls,
        ...current.polls,
      ].map((poll) => [poll.documentId, poll]),
    ).values(),
  ).sort(
    (a, b) =>
      a.publishedAt.localeCompare(b.publishedAt) || a.documentId - b.documentId,
  );
  const retrievedOn = [
    current.retrievedOn,
    history.retrievedOn,
    polls.at(-1)?.publishedAt ?? history.retrievedOn,
  ].sort((a, b) => b.localeCompare(a))[0];
  const scenarioIds = new Set(workspace.archivedScenarioDocumentIds);
  const deposits = new Map(
    workspace.review?.deposits.map((deposit) => [deposit.documentId, deposit]),
  );
  const scenarioArchive = workspace.extractions
    .flatMap((extraction) => {
      const deposit = deposits.get(extraction.documentId);
      if (
        extraction.status !== "scenarios" ||
        !scenarioIds.has(extraction.documentId) ||
        !deposit
      )
        return [];
      const { title, pollster, publishedAt } = deposit;
      return [{ title, pollster, publishedAt, extraction }];
    })
    .sort(
      (a, b) =>
        (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "") ||
        b.extraction.documentId - a.extraction.documentId,
    );
  return {
    ...workspace,
    publishOnline,
    publishedDocumentIds,
    coalitionReviewRequiredIds,
    sourceLinks: includeSourceLinks
      ? await adminDepositSources(deposits.keys())
      : [],
    archive: { ...history, retrievedOn, polls: applyPollRectifications(polls) },
    scenarioArchive,
  };
}

export async function localPollingData() {
  const configuration = adminConnection();
  if (
    !configuration ||
    !localAdminEnvironment(configuration.url) ||
    !pollReviewEnabled()
  )
    return null;

  const host = (await headers()).get("host");
  if (!host || !/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(host))
    return null;

  try {
    const data = await adminPollData({ includeSourceLinks: false });
    const additions = archivedPolls(data);
    const eligible = additions.flatMap(({ poll, averagePolicy }) =>
      averagePolicy === "eligible" ? [poll] : [],
    );
    return { archive: data.archive, additions, eligible };
  } catch (error) {
    console.error("Could not load the local survey archive", error);
    return null;
  }
}

export async function savePollDecision(
  change: PollDecisionChange,
  actor: string,
) {
  const { data, error } = await pollDatabase().rpc("set_admin_poll_decision", {
    p_document_id: change.documentId,
    p_pdf_digest: change.pdfSha256,
    p_decision: change.decision,
    p_previous_decided_at: change.previousDecidedAt,
    p_actor: actor,
  });
  if (error)
    throw new Error("Could not save the local draft decision", {
      cause: error,
    });
  return data === true;
}

export async function archivePoll(request: PollArchiveRequest) {
  const { data, error } = await pollDatabase().rpc(
    "review_and_archive_admin_national_vote_extraction",
    {
      p_document_id: request.documentId,
      p_pdf_digest: request.pdfSha256,
      p_data_version: request.dataVersion ?? null,
      p_confirmed: request.confirmed ?? false,
    },
  );
  if (error)
    throw new Error("Could not archive the local poll", { cause: error });
  return pollArchiveResultSchema.parse(data);
}

export async function publishPreparedDeposit(
  request: PollArchiveRequest,
): Promise<PollArchiveResult> {
  if (sitePublicationPaused()) return { status: "publication-blocked" };
  const {
    documentId,
    pdfSha256,
    dataVersion,
    confirmed,
    coalitionComposition,
  } = request;
  if (!dataVersion) return { status: "not-ready" };
  const workspace = await adminPollData({ includeSourceLinks: false });
  const extraction = workspace.extractions.find(
    (entry) =>
      entry.documentId === documentId &&
      entry.pdfSha256 === pdfSha256 &&
      entry.dataVersion === dataVersion,
  );
  if (
    extraction?.status !== "ready" ||
    (extraction.origin === "pdf" && !confirmed)
  )
    return { status: "not-ready" };

  const prepared = await prepareSelectedPollPublication(
    { ...extraction.poll, averagePolicy: extraction.averagePolicy },
    coalitionComposition,
  );
  if (prepared.status !== "prepared") return prepared;
  if (sitePublicationPaused()) return { status: "publication-blocked" };
  const { data, error } = await pollDatabase().rpc(
    "publish_admin_poll_extraction",
    {
      p_document_id: documentId,
      p_pdf_digest: pdfSha256,
      p_data_version: dataVersion,
      p_expected: prepared.expected,
      p_manifest: prepared.manifest,
      p_payload: prepared.payload,
      p_coalition_review: prepared.coalitionReview,
    },
  );
  if (error?.code === "40001") return { status: "pointer-changed" };
  if (error)
    throw new Error("Could not publish the reviewed poll", { cause: error });
  return pollArchiveResultSchema.parse(data);
}

function approvedDeposit(workspace: AdminPollData, document: PollDocument) {
  const deposit = workspace.review?.deposits.find(
    ({ documentId, pdfSha256 }) =>
      documentId === document.documentId && pdfSha256 === document.pdfSha256,
  );
  const decision = workspace.decisions.find(
    ({ documentId, pdfSha256 }) =>
      documentId === document.documentId && pdfSha256 === document.pdfSha256,
  );
  return decision?.decision === "approved" ? deposit : undefined;
}

async function savePreparedPoll(
  entry: NationalVoteExtraction,
  previousDataVersion?: string,
) {
  const { data, error } = await pollDatabase().rpc(
    "prepare_admin_national_vote_extraction",
    { p_entry: { ...entry, previousDataVersion } },
  );
  if (error)
    throw new Error("Could not prepare the local poll", { cause: error });
  return data === true;
}

export async function preparePoll(preparation: PollPreparation) {
  const deposit = approvedDeposit(
    await adminPollData({ includeSourceLinks: false }),
    preparation,
  );
  if (!deposit) return "not-ready";

  const {
    sourcePage,
    question,
    sampleBasis,
    note,
    previousDataVersion,
    ...input
  } = preparation;
  const poll = surveySchema.safeParse({
    ...input,
    title: deposit.title,
    pollster: deposit.pollster,
    commissioner: deposit.commissioner,
    questionType: "party-vote",
  });
  if (
    !poll.success ||
    (deposit.publishedAt && deposit.publishedAt !== input.publishedAt) ||
    (input.nonExpressedShare === null && input.nonExpressedBase) ||
    new Set(
      input.results.map(({ label }) => label.trim().toLocaleLowerCase("it")),
    ).size !== input.results.length
  )
    return "invalid";

  const averagePolicy =
    sampleBasis === "excluded"
      ? "excluded"
      : sampleBasis === "independent" && input.nonExpressedShare !== null
        ? "eligible"
        : "requires-review";
  if (
    averagePolicy === "eligible" &&
    !["it-ir-04", "it-ir-29", "it-ir-63", "it-ir-20"].every((partyId) =>
      poll.data.results.some((result) => result.partyId === partyId),
    )
  )
    return "missing-parties";

  const saved = await savePreparedPoll(
    {
      documentId: deposit.documentId,
      pdfSha256: deposit.pdfSha256,
      origin: "manual",
      dataVersion: randomUUID(),
      status: "ready",
      sourcePage,
      question,
      note,
      averagePolicy,
      poll: poll.data,
    },
    previousDataVersion,
  );
  return saved ? "prepared" : "not-ready";
}

export async function readReviewPdf(
  review: PollReview | null,
  documentId: number,
) {
  if (!review) return null;
  const deposit = review.deposits.find(
    (item) => item.documentId === documentId,
  );
  if (!deposit) return null;
  const { data, error } = await pollDatabase().rpc("admin_poll_review_pdf", {
    p_digest: deposit.pdfSha256,
  });
  if (error)
    throw new Error("Could not read the official PDF", { cause: error });
  return typeof data === "string" ? Buffer.from(data, "base64") : null;
}

const execute = promisify(execFile);
let pendingReview: Promise<unknown> | undefined;

function localPython() {
  const windows = process.platform === "win32";
  const virtualPython = join(
    process.cwd(),
    ".venv",
    windows ? "Scripts/python.exe" : "bin/python",
  );
  return existsSync(virtualPython)
    ? virtualPython
    : windows
      ? "python"
      : "python3";
}

export async function fetchPollSources() {
  if (!pollReviewEnabled()) throw new Error("Source checking is unavailable");
  const options = { cwd: process.cwd(), timeout: 240_000, windowsHide: true };
  const directory = await mkdtemp(join(tmpdir(), "electionopen-polls-"));
  const outcome: PollDiscoveryOutcome = {};
  try {
    for (const [file, args] of [
      ["deposits", ["-m", "pipeline.fetch_polls", "--review-db", "--discover"]],
      ["direct", ["-m", "pipeline.poll_sources", "--record"]],
    ] as const) {
      const report = join(directory, `${file}.json`);
      try {
        await execute(
          localPython(),
          [...args, "--status-report", report],
          options,
        );
      } catch (error) {
        console.error(`Poll acquisition failed (${file})`, error);
      }
      try {
        outcome[file] = pollAcquisitionReportSchema.parse(
          JSON.parse(await readAcquisitionReport(report, "utf8")),
        );
      } catch (error) {
        console.error(
          `Could not read local poll acquisition report (${file})`,
          error,
        );
      }
    }
    return outcome;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export async function searchOfficialSourceDeposit(
  series: string,
  surveyDate: string,
) {
  if (!pollReviewEnabled()) throw new Error("Source checking is unavailable");
  await execute(
    localPython(),
    [
      "-m",
      "pipeline.fetch_polls",
      "--review-db",
      "--sources-only",
      "--source-series",
      series,
      "--source-date",
      surveyDate,
    ],
    { cwd: process.cwd(), timeout: 60_000, windowsHide: true },
  );
}

async function classifyImportedPdf(pdf: Buffer): Promise<PollKind> {
  try {
    const classifier = execute(
      localPython(),
      ["-m", "pipeline.extract_poll_pdf", "--classify-stdin"],
      {
        cwd: process.cwd(),
        timeout: 15_000,
        maxBuffer: 8 * 1024,
        windowsHide: true,
      },
    );
    classifier.child.stdin?.on("error", () => {});
    classifier.child.stdin?.end(pdf);
    const result = await classifier;
    return pollKindSchema.parse(result.stdout.trim());
  } catch {
    return "unclassified";
  }
}

export async function queuePollExtraction(document: PollDocument) {
  const { data, error } = await pollDatabase().rpc(
    "queue_admin_poll_extraction",
    { p_document_id: document.documentId, p_pdf_digest: document.pdfSha256 },
  );
  if (error)
    throw new Error("Could not queue the local PDF extraction", {
      cause: error,
    });
  return z.enum(["queued", "unchanged", "not-ready"]).parse(data);
}

export function fetchPollReview() {
  if (!pollReviewEnabled())
    throw new Error("Review is available in local development only");

  pendingReview ??= execute(
    localPython(),
    ["-m", "pipeline.fetch_polls", "--review-db", "--discover"],
    {
      cwd: process.cwd(),
      timeout: 90_000,
      windowsHide: true,
    },
  ).finally(() => {
    pendingReview = undefined;
  });
  return pendingReview;
}
