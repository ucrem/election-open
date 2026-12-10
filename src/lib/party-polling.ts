import { z } from "zod";
import pollsterAliases from "../../data/it/pollster-aliases.json";
import snapshot from "../../public/data/v1/it/national-polls.json";
import historySnapshot from "../../public/data/v1/it/national-polls-history.json";
import {
  ballotOptionId,
  normalizeLabel,
  sourcePartyId,
} from "./electoral-lists";
import {
  coalitionCompositionSchema,
  compositionFitsBallot,
} from "./coalition-composition";
import { pollCommissioner, pollText } from "./poll-text";
import { partyRegister } from "./party-register";
import { applyPollRectifications } from "./poll-rectifications";

const percent = z.number().min(0).max(100);
export const pollAveragePolicySchema = z.enum([
  "eligible",
  "requires-review",
  "excluded",
]);
const registeredIds = new Set(partyRegister.parties.map((party) => party.id));
const coalitionBallotSchema = z.strictObject({
  publicationUrl: z.url({ protocol: /^https$/ }),
  results: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
        label: pollText,
        share: percent,
      }),
    )
    .refine(
      (results) =>
        results.filter(({ id }) => id !== "other").length >= 2 &&
        new Set(results.map(({ id }) => id)).size === results.length &&
        Math.abs(results.reduce((sum, { share }) => sum + share, 0) - 100) <=
          0.21,
      "Expected distinct options and a ballot total within rounding tolerance",
    ),
});

const surveyFields = z.strictObject({
  title: pollText,
  pollster: pollText,
  commissioner: pollCommissioner,
  mode: pollText,
  sampleSize: z.number().int().positive(),
  questionType: z.enum(["party-vote", "party-vote-in-coalition-scenario"]),
  fieldworkStart: z.iso.date(),
  fieldworkEnd: z.iso.date(),
  publishedAt: z.iso.date(),
  nonExpressedShare: percent.nullable(),
  nonExpressedBase: z.literal("intending-to-vote").optional(),
  nonExpressedKind: z.literal("undecided-and-abstention").optional(),
  averagePolicy: pollAveragePolicySchema.optional(),
  publicationUrl: z.url({ protocol: /^https$/ }).optional(),
  coalitionBallot: coalitionBallotSchema.optional(),
  coalitionComposition: coalitionCompositionSchema.optional(),
  results: z
    .array(
      z.strictObject({
        label: pollText,
        share: percent,
        partyId: z
          .string()
          .refine((id) => registeredIds.has(id))
          .optional(),
      }),
    )
    .min(1),
});

function validSurvey(survey: z.infer<typeof surveyFields>) {
  const mapped = survey.results
    .map((result) => ballotOptionId(result, survey.fieldworkEnd))
    .filter((id) => id !== undefined);
  const total = survey.results.reduce((sum, result) => sum + result.share, 0);
  return (
    survey.fieldworkStart <= survey.fieldworkEnd &&
    survey.fieldworkEnd <= survey.publishedAt &&
    new Set(mapped).size === mapped.length &&
    (!survey.coalitionComposition ||
      compositionFitsBallot(survey.coalitionComposition, survey.results)) &&
    Math.abs(total - 100) <= 0.21
  );
}

const invalidSurvey =
  "Invalid survey dates, repeated party IDs or vote total outside rounding tolerance";

export const surveySchema = surveyFields
  .extend({
    documentId: z.number().int().positive(),
    pdfSha256: z.string().regex(/^[a-f0-9]{64}$/),
    sourcePublication: z.undefined().optional(),
  })
  .refine(validSurvey, invalidSurvey);

export const sourceSurveySchema = surveyFields
  .extend({
    // The internal key is disjoint from positive official document IDs.
    documentId: z.number().int().negative(),
    pdfSha256: z.undefined().optional(),
    publicationUrl: z.url({ protocol: /^https$/ }),
    results: surveyFields.shape.results.transform((rows) =>
      rows.map((row) => {
        const partyId = row.partyId ?? sourcePartyId(row.label);
        return partyId ? { ...row, partyId } : row;
      }),
    ),
    sourcePublication: z.strictObject({
      series: z.string(),
      channel: z.string(),
      validatedAt: z.iso.datetime({ offset: true }),
      depositId: z.number().int().positive().optional(),
    }),
  })
  .refine(validSurvey, invalidSurvey);

export const calculationSurveySchema = z.union([
  surveySchema,
  sourceSurveySchema,
]);

export const pollingSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    country: z.literal("IT"),
    population: z.literal("national-adults"),
    base: z.literal("expressed-vote-intentions"),
    sourceUrl: z.literal("https://www.sondaggipoliticoelettorali.it/"),
    retrievedOn: z.iso.date(),
    polls: z.array(calculationSurveySchema).min(1),
  })
  .refine(
    (data) => {
      return (
        new Set(data.polls.map((poll) => poll.documentId)).size ===
          data.polls.length &&
        data.polls.every((poll) => poll.publishedAt <= data.retrievedOn)
      );
    },
    {
      message:
        "Repeated source documents or publication after the retrieval date",
    },
  );

export type Survey = z.infer<typeof calculationSurveySchema>;
export type PollingSnapshot = z.infer<typeof pollingSchema>;

export type PollPoint = {
  date: string;
  share: number;
  documents: number[];
};

export type PartyPollSummary = {
  current: PollPoint;
  trend: PollPoint[];
};

export type PartyPollSnapshot = {
  date: string;
  shares: Partial<Record<string, number>>;
};

export type PollDateRange = {
  start: string;
  end: string;
};

export const POLLING_WINDOW_DAYS = 21;
const DAY = 86_400_000;

export function pollingWindowStart(asOf: string) {
  return new Date(Date.parse(asOf) - (POLLING_WINDOW_DAYS - 1) * DAY)
    .toISOString()
    .slice(0, 10);
}

function canonicalPollster(pollster: string) {
  const aliases: Record<string, string> = pollsterAliases;
  const label = normalizeLabel(pollster);
  return aliases[label] ?? label;
}

export function latestPollsAt<Poll extends Survey>(
  polls: Poll[],
  asOf: string,
) {
  const firstDay = pollingWindowStart(asOf);
  const byPollster = new Map<string, Poll>();
  for (const poll of polls.toSorted(compareFieldwork)) {
    if (
      poll.publishedAt <= asOf &&
      firstDay <= poll.fieldworkEnd &&
      poll.fieldworkEnd <= asOf
    ) {
      byPollster.set(canonicalPollster(poll.pollster), poll);
    }
  }
  return [...byPollster.values()];
}

export function latestPublishedPoll(polls: readonly Survey[]) {
  return polls.toSorted(
    (a, b) =>
      b.publishedAt.localeCompare(a.publishedAt) || compareFieldwork(b, a),
  )[0];
}

function isSwgLa7VoteScenario(poll: Survey) {
  // The routine SWG/La7 ballot reports this share as "Non si esprime".
  return (
    poll.questionType === "party-vote-in-coalition-scenario" &&
    canonicalPollster(poll.pollster) === "SWG" &&
    /^(?:TG)?LA7$/.test(normalizeLabel(poll.commissioner))
  );
}

export function unexpressedVoteAverage(polls: Survey[], asOf: string) {
  const comparable = latestPollsAt(
    polls.filter(
      (poll): poll is Survey & { nonExpressedShare: number } =>
        poll.nonExpressedShare !== null &&
        poll.nonExpressedBase !== "intending-to-vote" &&
        (poll.nonExpressedKind === "undecided-and-abstention" ||
          isSwgLa7VoteScenario(poll)),
    ),
    asOf,
  );
  if (comparable.length < 2) return undefined;

  let weighted = 0;
  let samples = 0;
  for (const { nonExpressedShare, sampleSize } of comparable) {
    weighted += nonExpressedShare * sampleSize;
    samples += sampleSize;
  }
  return {
    share: weighted / samples,
    pollsters: comparable.map(({ pollster }) => pollster).sort(),
  };
}

function pointsAt(polls: Survey[], asOf: string) {
  const totals = new Map<
    string,
    { weightedSum: number; weight: number; documents: number[] }
  >();
  for (const poll of latestPollsAt(polls, asOf)) {
    for (const row of poll.results) {
      const id = ballotOptionId(row, poll.fieldworkEnd);
      if (!id) continue;
      const current = totals.get(id) ?? {
        weightedSum: 0,
        weight: 0,
        documents: [],
      };
      current.weightedSum += row.share * poll.sampleSize;
      current.weight += poll.sampleSize;
      current.documents.push(poll.documentId);
      totals.set(id, current);
    }
  }
  return new Map(
    Array.from(totals, ([id, { weightedSum, weight, documents }]) => [
      id,
      {
        date: asOf,
        share: weightedSum / weight,
        documents: documents.sort((a, b) => a - b),
      },
    ]),
  );
}

function compareFieldwork(a: Survey, b: Survey) {
  return (
    a.fieldworkEnd.localeCompare(b.fieldworkEnd) ||
    a.publishedAt.localeCompare(b.publishedAt) ||
    a.documentId - b.documentId
  );
}

function summarizePolls(polls: Survey[]) {
  const dates = [...new Set(polls.map((poll) => poll.publishedAt))].sort();
  const snapshots = dates.map((date) => pointsAt(polls, date));
  const latest = snapshots[snapshots.length - 1];
  const summaries = new Map<string, PartyPollSummary>(
    Array.from(latest, ([id, current]) => {
      const history = snapshots.flatMap((points) => {
        const point = points.get(id);
        return point ? [point] : [];
      });
      const trend = history.filter(
        (point, index) =>
          index === 0 ||
          point.documents.join(",") !== history[index - 1].documents.join(","),
      );
      return [id, { current, trend }];
    }),
  );
  const timeline: PartyPollSnapshot[] = dates.map((date, index) => ({
    date,
    shares: Object.fromEntries(
      Array.from(snapshots[index], ([id, point]) => [id, point.share]),
    ),
  }));
  return { summaries, timeline };
}

export const nationalPolling = pollingSchema.parse(snapshot);
export function selectCoalitionPoll(polls: Survey[], asOf: string) {
  const start = pollingWindowStart(asOf);
  return polls
    .filter(
      (poll) =>
        poll.coalitionBallot &&
        poll.publishedAt <= asOf &&
        poll.fieldworkEnd >= start,
    )
    .toSorted((a, b) => compareFieldwork(b, a))[0];
}
export const { summaries: partyPolling, timeline: partyPollingTimeline } =
  summarizePolls(nationalPolling.polls);
export const currentPollCutoff = partyPollingTimeline.at(-1)!.date;
export const nationalPollingPath = "/data/v1/it/national-polls.json";
export const nationalPollingHistoryPath =
  "/data/v1/it/national-polls-history.json";

export const nationalHistory = pollingSchema.parse(historySnapshot);
const combinedPolls = new Map(
  [...nationalHistory.polls, ...nationalPolling.polls].map((poll) => [
    poll.documentId,
    poll,
  ]),
);
export const nationalPollArchive = Array.from(combinedPolls.values());

export function pollDateRange(end: string, months: number): PollDateRange {
  const [year, month, day] = end.split("-").map(Number);
  const startMonth = month - 1 - months;
  const lastDayOfMonth = new Date(
    Date.UTC(year, startMonth + 1, 0),
  ).getUTCDate();
  const start = new Date(
    Date.UTC(year, startMonth, Math.min(day, lastDayOfMonth)),
  )
    .toISOString()
    .slice(0, 10);
  return { start, end };
}

function annualComparison(polls: Survey[]) {
  const { summaries, timeline } = summarizePolls(polls);
  const range = pollDateRange(timeline[timeline.length - 1].date, 12);
  return {
    range,
    summaries,
    timeline: timeline.filter(({ date }) => date >= range.start),
  };
}

const allPolls = nationalPollArchive
  .filter(({ averagePolicy }) => !averagePolicy || averagePolicy === "eligible")
  .toSorted(compareFieldwork);
export const annualPartyPolling = annualComparison(allPolls);

export function partyAverageTrend(
  partyId: string,
  recent: PollPoint[],
  annual = annualPartyPolling,
) {
  if (recent.length !== 1) return recent;
  const [current] = recent;
  const currentDocuments = current.documents.join(",");
  const earlier = annual.summaries
    .get(partyId)
    ?.trend.filter(
      ({ date, documents }) =>
        date >= annual.range.start &&
        date < current.date &&
        documents.join(",") !== currentDocuments,
    );
  return earlier?.length ? [...earlier, current] : recent;
}

function pollingInsights(
  current: Survey[],
  archive: Survey[],
  { start, end }: PollDateRange,
) {
  const previousDate = new Date(Date.parse(end) - 30 * DAY)
    .toISOString()
    .slice(0, 10);
  const monthlyCounts = new Map<string, number>();
  for (const poll of archive) {
    if (poll.publishedAt < start || poll.publishedAt > end) continue;
    const month = poll.publishedAt.slice(0, 7);
    monthlyCounts.set(month, (monthlyCounts.get(month) ?? 0) + 1);
  }
  const [year, month] = start.split("-").map(Number);

  return {
    previousDate,
    previousAverages: pointsAt(archive, previousDate),
    latestByPollster: latestPollsAt(current, end),
    monthlyPublications: Array.from({ length: 13 }, (_, index) => {
      const date = new Date(Date.UTC(year, month - 1 + index, 1))
        .toISOString()
        .slice(0, 10);
      return { date, count: monthlyCounts.get(date.slice(0, 7)) ?? 0 };
    }),
  };
}

export const pollInsights = pollingInsights(
  nationalPolling.polls,
  allPolls,
  annualPartyPolling.range,
);

const publishedAnalytics = {
  averages: partyPolling,
  annual: annualPartyPolling,
  insights: pollInsights,
  latest: currentPollCutoff,
  currentPolls: nationalPolling.polls,
};

export function pollingAnalytics(additionalEligiblePolls: Survey[]) {
  const additions = new Map<number, Survey>();
  for (const poll of additionalEligiblePolls) {
    if (!combinedPolls.has(poll.documentId))
      additions.set(poll.documentId, poll);
  }
  if (!additions.size) return publishedAnalytics;

  return calculatePolling(
    [...nationalPolling.polls, ...additions.values()],
    [...allPolls, ...additions.values()].sort(compareFieldwork),
  );
}

export function calculationInputs(
  current: PollingSnapshot,
  history: PollingSnapshot,
  additions: Survey[],
) {
  const known = new Set(
    [...current.polls, ...history.polls].map((poll) => poll.documentId),
  );
  const primaryIds = new Set(
    additions
      .filter((poll) => !poll.sourcePublication)
      .map((poll) => poll.documentId),
  );
  const newPolls = additions.filter((poll) => {
    const deposit = poll.sourcePublication?.depositId;
    return (
      !known.has(poll.documentId) &&
      (deposit === undefined ||
        (!known.has(deposit) && !primaryIds.has(deposit)))
    );
  });
  const qualifies = (poll: Survey) =>
    !poll.averagePolicy || poll.averagePolicy === "eligible";
  const latest = applyPollRectifications([
    ...current.polls.filter(qualifies),
    ...newPolls.filter(qualifies),
  ]);
  const all = applyPollRectifications([
    ...history.polls,
    ...current.polls,
    ...newPolls,
  ]);
  const archive = Array.from(
    new Map(all.map((poll) => [poll.documentId, poll])).values(),
  );
  return {
    analytics: calculatePolling(latest, archive.filter(qualifies)),
    current: pollingSnapshotWithRows(current, latest),
    history: pollingSnapshotWithRows(history, archive),
  };
}

function pollingSnapshotWithRows(snapshot: PollingSnapshot, rows: Survey[]) {
  const polls = rows.toSorted(
    (a, b) =>
      a.publishedAt.localeCompare(b.publishedAt) || a.documentId - b.documentId,
  );
  const retrievedOn = [snapshot.retrievedOn, polls.at(-1)?.publishedAt ?? ""]
    .sort()
    .at(-1)!;
  return { ...snapshot, polls, retrievedOn };
}

function calculatePolling(current: Survey[], archive: Survey[]) {
  const { summaries: averages, timeline } = summarizePolls(current);
  const annual = annualComparison(archive);
  return {
    averages,
    annual,
    insights: pollingInsights(current, archive, annual.range),
    latest: timeline[timeline.length - 1].date,
    currentPolls: current,
  };
}
