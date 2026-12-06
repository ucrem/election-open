import { z } from "zod";
import snapshot from "../../public/data/v1/it/national-polls.json";
import historySnapshot from "../../public/data/v1/it/national-polls-history.json";
import { partyRegister } from "./party-register";

const percent = z.number().min(0).max(100);
const registeredIds = new Set(partyRegister.parties.map((party) => party.id));
const coalitionBallotSchema = z.strictObject({
  publicationUrl: z.url({ protocol: /^https$/ }),
  results: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
        label: z.string().min(1),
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

const surveySchema = z
  .strictObject({
    documentId: z.number().int().positive(),
    pdfSha256: z.string().regex(/^[a-f0-9]{64}$/),
    title: z.string().min(1),
    pollster: z.string().min(1),
    commissioner: z.string().min(1),
    mode: z.string().min(1),
    sampleSize: z.number().int().positive(),
    questionType: z.enum(["party-vote", "party-vote-in-coalition-scenario"]),
    fieldworkStart: z.iso.date(),
    fieldworkEnd: z.iso.date(),
    publishedAt: z.iso.date(),
    nonExpressedShare: percent,
    publicationUrl: z.url({ protocol: /^https$/ }).optional(),
    coalitionBallot: coalitionBallotSchema.optional(),
    results: z
      .array(
        z.strictObject({
          label: z.string().min(1),
          share: percent,
          partyId: z
            .string()
            .refine((id) => registeredIds.has(id))
            .optional(),
        }),
      )
      .min(1),
  })
  .refine(
    (survey) => {
      const mapped = survey.results.flatMap((result) =>
        result.partyId ? [result.partyId] : [],
      );
      const total = survey.results.reduce(
        (sum, result) => sum + result.share,
        0,
      );
      return (
        survey.fieldworkStart <= survey.fieldworkEnd &&
        survey.fieldworkEnd <= survey.publishedAt &&
        new Set(mapped).size === mapped.length &&
        Math.abs(total - 100) <= 0.21
      );
    },
    {
      message:
        "Invalid survey dates, repeated party IDs or vote total outside rounding tolerance",
    },
  );

const pollingSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    country: z.literal("IT"),
    population: z.literal("national-adults"),
    base: z.literal("expressed-vote-intentions"),
    sourceUrl: z.literal("https://www.sondaggipoliticoelettorali.it/"),
    retrievedOn: z.iso.date(),
    polls: z.array(surveySchema).min(1),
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

export type Survey = z.infer<typeof surveySchema>;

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

function latestPollsAt(polls: Survey[], asOf: string) {
  const firstDay = pollingWindowStart(asOf);
  const byPollster = new Map<string, Survey>();
  for (const poll of polls) {
    if (poll.publishedAt <= asOf && firstDay <= poll.fieldworkEnd) {
      byPollster.set(poll.pollster, poll);
    }
  }
  return [...byPollster.values()];
}

function pointsAt(polls: Survey[], asOf: string) {
  const totals = new Map<
    string,
    { weightedSum: number; weight: number; documents: number[] }
  >();
  for (const poll of latestPollsAt(polls, asOf)) {
    for (const { partyId, share } of poll.results) {
      if (!partyId) continue;
      const current = totals.get(partyId) ?? {
        weightedSum: 0,
        weight: 0,
        documents: [],
      };
      current.weightedSum += share * poll.sampleSize;
      current.weight += poll.sampleSize;
      current.documents.push(poll.documentId);
      totals.set(partyId, current);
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
  const byFieldwork = polls.toSorted(compareFieldwork);
  const dates = [...new Set(polls.map((poll) => poll.publishedAt))].sort();
  const snapshots = dates.map((date) => pointsAt(byFieldwork, date));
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
export const latestCoalitionPoll = nationalPolling.polls
  .toSorted(
    (a, b) =>
      b.fieldworkEnd.localeCompare(a.fieldworkEnd) ||
      b.publishedAt.localeCompare(a.publishedAt) ||
      b.documentId - a.documentId,
  )
  .find((poll) => poll.coalitionBallot);
export const { summaries: partyPolling, timeline: partyPollingTimeline } =
  summarizePolls(nationalPolling.polls);
export const nationalPollingPath = "/data/v1/it/national-polls.json";
export const nationalPollingHistoryPath =
  "/data/v1/it/national-polls-history.json";

const nationalHistory = pollingSchema.parse(historySnapshot);
const combinedPolls = new Map(
  [...nationalHistory.polls, ...nationalPolling.polls].map((poll) => [
    poll.documentId,
    poll,
  ]),
);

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

const allPolls = [...combinedPolls.values()].sort(compareFieldwork);
export const annualPartyPolling = annualComparison(allPolls);

const { start: annualStart, end: latestPublication } = annualPartyPolling.range;

export function partyAverageTrend(partyId: string, recent: PollPoint[]) {
  if (recent.length !== 1) return recent;
  const [current] = recent;
  const currentDocuments = current.documents.join(",");
  const earlier = annualPartyPolling.summaries
    .get(partyId)
    ?.trend.filter(
      ({ date, documents }) =>
        date >= annualStart &&
        date < current.date &&
        documents.join(",") !== currentDocuments,
    );
  return earlier?.length ? [...earlier, current] : recent;
}

const previousDate = new Date(Date.parse(latestPublication) - 30 * DAY)
  .toISOString()
  .slice(0, 10);

const monthlyCounts = new Map<string, number>();
for (const poll of allPolls) {
  if (poll.publishedAt < annualStart || poll.publishedAt > latestPublication)
    continue;
  const month = poll.publishedAt.slice(0, 7);
  monthlyCounts.set(month, (monthlyCounts.get(month) ?? 0) + 1);
}
const [year, month] = annualStart.split("-").map(Number);

export const pollInsights = {
  previousDate,
  previousAverages: pointsAt(allPolls, previousDate),
  latestByPollster: latestPollsAt(
    nationalPolling.polls.toSorted(compareFieldwork),
    latestPublication,
  ),
  monthlyPublications: Array.from({ length: 13 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 + index, 1))
      .toISOString()
      .slice(0, 10);
    return { date, count: monthlyCounts.get(date.slice(0, 7)) ?? 0 };
  }),
};
