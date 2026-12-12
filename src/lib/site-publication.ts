import "server-only";

import { connection } from "next/server";
import { cache } from "react";
import { z } from "zod";
import staticHashes from "../../data/it/publication-static-assets.json";
import projection from "../../public/data/v1/it/municipal-projection-summary.json";
import windows from "../../data/it/publication-pauses.json";
import { pollDatabase } from "./admin-poll-database";
import { runsWithDatabase } from "./admin-session";
import {
  coalitionCompositionSchema,
  coalitionReviewSchema,
  compositionFitsBallot,
} from "./coalition-composition";
import {
  calculationInputs,
  latestPollsAt,
  latestPublishedPoll,
  pollingSchema,
  sourceSurveySchema,
  surveySchema,
  type PollingSnapshot,
  type Survey,
} from "./party-polling";
import { programCatalogSchema, type ProgramCatalog } from "./program-catalog";
import { assertPublicationQuality } from "./publication-quality";
import {
  pauseClock,
  previewWindows,
  publicationPaused,
} from "./publication-policy.mjs";
import { publicCatalog } from "./program-public-catalog";
import {
  manifestContentsAgree,
  publicationJson,
  publicationManifest,
  sha256,
  staticPublicationBundleId,
} from "./publication-manifest.mjs";

const digest = z.string().regex(/^[a-f0-9]{64}$/);
export const publicationIdSchema = digest;
export const pollingCandidateSchema = z.strictObject({
  current: pollingSchema,
  history: pollingSchema,
  additions: z.array(surveySchema),
  sources: z.array(sourceSurveySchema),
});
const payloadSchema = z.strictObject({
  currentIds: z.array(z.number().int()).min(1),
  currentRetrievedOn: z.iso.date(),
  history: pollingSchema,
  programs: programCatalogSchema,
});
const manifestSchema = z.looseObject({
  schemaVersion: z.literal(1),
  country: z.literal("IT"),
  publicationId: digest,
  staticBundleId: digest,
  generatedAt: z.iso.datetime(),
  builtAt: z.iso.datetime(),
  commit: z.string().nullable(),
  mode: z.enum(["active", "candidate", "static", "preview", "legacy"]),
  snapshotRetrievedOn: z.iso.date(),
  latestPollPublishedAt: z.iso.date(),
  historicalCutoff: z.iso.date(),
  projectionAsOf: z.iso.date(),
  projectionModelVersion: z.string().min(1).optional(),
  projectionInput: z.object({
    documentIds: z.array(z.number().int()),
    sha256: digest,
  }),
  dependencies: z.record(z.string(), z.array(z.string())),
  sha256: z.record(z.string(), digest),
});
const storedSchema = z.strictObject({
  manifest: manifestSchema,
  payload: payloadSchema,
});

type Payload = z.infer<typeof payloadSchema>;
export type SiteDocuments = {
  current: PollingSnapshot;
  history: PollingSnapshot;
  programs: ProgramCatalog;
};

const commit = () =>
  process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? null;

export function describePublication(
  documents: SiteDocuments,
  mode: Parameters<typeof publicationManifest>[0]["mode"],
  generatedAt = new Date().toISOString(),
  gitCommit = commit(),
) {
  return publicationManifest({
    ...documents,
    projection,
    generatedAt,
    commit: gitCommit,
    mode,
    hashes: {
      ...staticHashes,
      "national-polls.json": sha256(publicationJson(documents.current)),
      "national-polls-history.json": sha256(publicationJson(documents.history)),
      "programs.json": sha256(publicationJson(documents.programs)),
    },
  });
}

function restore(payload: Payload): SiteDocuments {
  const polls = new Map(
    payload.history.polls.map((poll) => [poll.documentId, poll]),
  );
  if (new Set(payload.currentIds).size !== payload.currentIds.length) {
    throw new Error("Repeated document in publication membership");
  }
  return {
    current: pollingSchema.parse({
      ...payload.history,
      retrievedOn: payload.currentRetrievedOn,
      polls: payload.currentIds.map((id) => polls.get(id)),
    }),
    history: payload.history,
    programs: payload.programs,
  };
}

export async function readStoredPublication(id?: string, historical = false) {
  const { data, error } = await pollDatabase().rpc("read_site_publication", {
    p_bundle_id: staticPublicationBundleId(staticHashes),
    p_publication_id: id ?? null,
  });
  if (error)
    throw new Error("Could not read the public snapshot", { cause: error });
  if (data === null) return null;
  const { manifest: stored, payload } = storedSchema.parse(data);
  const documents = restore(payload);
  const manifest = { ...stored, mode: "active" as const };
  if (
    !manifestContentsAgree(manifest, {
      "national-polls.json": documents.current,
      "national-polls-history.json": documents.history,
      "programs.json": documents.programs,
    })
  ) {
    throw new Error("Stored documents do not match their publication ID");
  }
  if (
    !historical &&
    describePublication(documents, "active").publicationId !==
      manifest.publicationId
  ) {
    throw new Error(
      "Publication data or deployed artifacts differ from the active manifest",
    );
  }
  return { manifest, payload, ...documents };
}

export const activePublication = cache(async () => {
  if (!runsWithDatabase()) return null;
  await connection();
  return readStoredPublication();
});

export function sitePublicationPaused() {
  return publicationPaused(
    previewWindows(windows, process.env),
    process.env.ELECTIONOPEN_PAUSE_PUBLIC === "1",
    pauseClock(process.env),
  );
}

async function readCandidate() {
  const { data, error } = await pollDatabase().rpc(
    "site_publication_candidate_with_coalitions",
  );
  if (error)
    throw new Error("Could not load a publication candidate", { cause: error });
  return z
    .strictObject({
      polling: pollingCandidateSchema,
      programs: programCatalogSchema,
      coalitionReviews: z.array(coalitionReviewSchema),
    })
    .parse(data);
}

type CoalitionReview = z.infer<typeof coalitionReviewSchema>;

function coalitionReviewKey(poll: Pick<Survey, "documentId" | "publishedAt">) {
  return JSON.stringify([poll.documentId, poll.publishedAt]);
}

function withCoalitionReview<Poll extends Survey>(
  poll: Poll,
  review?: CoalitionReview,
): Poll {
  if (
    review &&
    (!review.ballotHash || review.ballotHash === coalitionBallotHash(poll)) &&
    compositionFitsBallot(review.composition, poll.results)
  ) {
    return { ...poll, coalitionComposition: review.composition };
  }
  const ballot = { ...poll };
  delete ballot.coalitionComposition;
  return ballot;
}

async function loadCandidate() {
  const candidate = await readCandidate();
  const reviews = new Map(
    candidate.coalitionReviews.map((row) => [coalitionReviewKey(row), row]),
  );
  const attach = <Poll extends Survey>(poll: Poll) =>
    withCoalitionReview(poll, reviews.get(coalitionReviewKey(poll)));
  const { current, history, additions, sources } = candidate.polling;
  return {
    input: calculationInputs(
      { ...current, polls: current.polls.map(attach) },
      { ...history, polls: history.polls.map(attach) },
      [...additions, ...sources].map(attach),
    ),
    programs: candidate.programs,
  };
}

function candidateCoalitionPolls({
  currentPolls,
  latest,
}: ReturnType<typeof calculationInputs>["analytics"]) {
  const latestPoll = latestPublishedPoll(currentPolls);
  const selected = latestPollsAt(currentPolls, latest);
  return selected.some(({ documentId }) => documentId === latestPoll.documentId)
    ? selected
    : [...selected, latestPoll];
}

function coalitionBallotHash(poll: Survey) {
  return sha256(
    publicationJson({
      fieldworkEnd: poll.fieldworkEnd,
      results: poll.results,
    }),
  );
}

export async function saveCoalitionReview(
  review: z.infer<typeof coalitionReviewSchema> & { ballotHash: string },
) {
  const { input } = await loadCandidate();
  const poll = candidateCoalitionPolls(input.analytics).find(
    ({ documentId, publishedAt }) =>
      documentId === review.documentId && publishedAt === review.publishedAt,
  );
  if (
    !poll ||
    coalitionBallotHash(poll) !== review.ballotHash ||
    !compositionFitsBallot(review.composition, poll.results)
  ) {
    return false;
  }
  const { error } = await pollDatabase().rpc("save_coalition_list_review", {
    p_document_id: review.documentId,
    p_published_at: review.publishedAt,
    p_ballot_hash: review.ballotHash,
    p_source: review.composition.source,
    p_centre_left: review.composition.centreLeft,
    p_centre_right: review.composition.centreRight,
  });
  if (error)
    throw new Error("Could not save the verified coalition composition", {
      cause: error,
    });
  return true;
}

function prepareDocuments(documents: SiteDocuments) {
  assertPublicationQuality(documents);
  const payload = {
    currentIds: documents.current.polls.map(({ documentId }) => documentId),
    currentRetrievedOn: documents.current.retrievedOn,
    history: documents.history,
    programs: documents.programs,
  };
  const manifest = describePublication(documents, "candidate");
  if (
    describePublication(restore(payload), "candidate").publicationId !==
    manifest.publicationId
  ) {
    throw new Error("The publication candidate cannot be restored exactly");
  }
  return { manifest, payload };
}

export async function preparePublication() {
  const { input, programs } = await loadCandidate();
  const { manifest, payload } = prepareDocuments({
    current: input.current,
    history: input.history,
    programs: publicCatalog(programs),
  });
  const coalitionPolls = candidateCoalitionPolls(input.analytics).map(
    (poll) => ({
      documentId: poll.documentId,
      publishedAt: poll.publishedAt,
      pollster: poll.pollster,
      commissioner: poll.commissioner,
      labels: poll.results.map(({ label }) => label),
      ballotHash: coalitionBallotHash(poll),
      source: poll.publicationUrl,
      composition: poll.coalitionComposition,
    }),
  );
  return { manifest, payload, coalitionPolls };
}

export async function pollsNeedingCoalitionReview(
  active: SiteDocuments,
  polls: Survey[],
) {
  const eligible = polls.filter(
    ({ averagePolicy }) => averagePolicy === "eligible",
  );
  if (eligible.length === 0) return [];
  const { coalitionReviews } = await readCandidate();
  const reviews = new Map(
    coalitionReviews.map((review) => [coalitionReviewKey(review), review]),
  );
  return eligible.flatMap((poll) => {
    const selected = withCoalitionReview(
      poll,
      reviews.get(coalitionReviewKey(poll)),
    );
    if (selected.coalitionComposition) return [];
    const input = calculationInputs(active.current, active.history, [selected]);
    return candidateCoalitionPolls(input.analytics).some(
      ({ documentId }) => documentId === selected.documentId,
    )
      ? [selected.documentId]
      : [];
  });
}

export async function prepareSelectedPollPublication(
  poll: Survey,
  composition?: z.infer<typeof coalitionCompositionSchema>,
) {
  const active = await readStoredPublication();
  if (!active) return { status: "publication-unavailable" } as const;

  const sameDeposit = active.history.polls.find(
    ({ documentId, sourcePublication }) =>
      documentId === poll.documentId ||
      sourcePublication?.depositId === poll.documentId,
  );
  if (sameDeposit) {
    return sameDeposit.documentId === poll.documentId &&
      sameDeposit.pdfSha256 === poll.pdfSha256
      ? ({ status: "published" } as const)
      : ({ status: "duplicate", duplicateOf: poll.documentId } as const);
  }

  const ballotHash = coalitionBallotHash(poll);
  const supplied = composition && {
    documentId: poll.documentId,
    publishedAt: poll.publishedAt,
    ballotHash,
    composition,
  };
  if (supplied && !compositionFitsBallot(supplied.composition, poll.results))
    return { status: "invalid-coalition-review" } as const;
  const { coalitionReviews } = await readCandidate();
  const saved = coalitionReviews.find(
    (review) => coalitionReviewKey(review) === coalitionReviewKey(poll),
  );
  const selected = withCoalitionReview(poll, supplied ?? saved);
  const input = calculationInputs(active.current, active.history, [selected]);
  if (
    candidateCoalitionPolls(input.analytics).some(
      ({ coalitionComposition }) => !coalitionComposition,
    )
  ) {
    return { status: "coalition-review-required" } as const;
  }
  return {
    status: "prepared",
    expected: active.manifest.publicationId,
    ...prepareDocuments({
      current: input.current,
      history: input.history,
      programs: active.programs,
    }),
    coalitionReview: supplied ?? null,
  } as const;
}

export async function activatePublication(
  expected: string | null,
  prepared: {
    manifest: ReturnType<typeof describePublication>;
    payload: Payload;
  },
) {
  const { data, error } = await pollDatabase().rpc(
    "activate_site_publication",
    {
      p_expected: expected,
      p_manifest: prepared.manifest,
      p_payload: prepared.payload,
    },
  );
  if (error)
    throw new Error("Could not activate the public snapshot", { cause: error });
  return data === true;
}

export function publicationDocument(
  value: unknown,
  filename: string,
  publicationId?: string,
) {
  const body = publicationJson(value);
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      ...(publicationId ? { "X-ElectionOpen-Publication": publicationId } : {}),
    },
  });
}
