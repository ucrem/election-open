import { describe, expect, it } from "vitest";
import swg from "../../data/it/poll-source-swg-2026-12-07.json";
import {
  annualPartyPolling,
  calculationInputs,
  nationalHistory,
  nationalPolling,
  partyAverageTrend,
  partyPolling,
  partyPollingTimeline,
  pollDateRange,
  pollInsights,
  pollingAnalytics,
  pollingWindowStart,
  sourceSurveySchema,
  surveySchema,
  unexpressedVoteAverage,
} from "./party-polling";

describe("Italian party cards polling", () => {
  it("repairs older polling text without changing identifiers or shares", () => {
    const source = nationalPolling.polls[0]!;
    const repaired = surveySchema.parse({
      ...source,
      title: "Voto, prioritÃ  e affluenza",
      commissioner: "Rai Â· Porta a Porta",
      results: [
        { label: "Fratelli dâ€™Italia", partyId: "it-ir-04", share: 29 },
        { label: "PiÃ¹ Europa", partyId: "it-ir-47", share: 2 },
        { label: "ITALIA VIVAâ€“C.RIF.", share: 3 },
        { label: "Altre liste già registrate", share: 66 },
      ],
    });
    expect(repaired).toMatchObject({
      documentId: source.documentId,
      pdfSha256: source.pdfSha256,
      title: "Voto, priorità e affluenza",
      commissioner: "Rai · Porta a Porta",
      results: [
        { label: "Fratelli d’Italia", partyId: "it-ir-04", share: 29 },
        { label: "Più Europa", partyId: "it-ir-47", share: 2 },
        { label: "ITALIA VIVA–C.RIF.", share: 3 },
        { label: "Altre liste già registrate", share: 66 },
      ],
    });
    expect(
      surveySchema.parse({ ...source, commissioner: "IL RIFOMISTA" })
        .commissioner,
    ).toBe("IL RIFORMISTA");
  });
  it("weights full-sample shares including the SWG ballot once per pollster", () => {
    const { currentPolls, latest } = pollingAnalytics([]);
    const youTrend = currentPolls.find(
      ({ documentId }) => documentId === 14482,
    )!;
    const onlyNumbers = currentPolls.find(
      ({ documentId }) => documentId === 14480,
    )!;
    const swgDeposit = currentPolls.find(
      ({ documentId }) => documentId === 14477,
    )!;
    const result = unexpressedVoteAverage(
      [
        ...currentPolls,
        {
          ...swgDeposit,
          fieldworkEnd: latest,
          publishedAt: latest,
          nonExpressedShare: 60,
          nonExpressedBase: "intending-to-vote",
        },
        { ...swgDeposit, pollster: "Other pollster" },
        {
          ...swgDeposit,
          commissioner: "Other commissioner",
          fieldworkEnd: latest,
          publishedAt: latest,
          nonExpressedShare: 50,
        },
      ],
      latest,
    );
    expect(result?.pollsters).toEqual(["Only Numbers", "SWG", "YouTrend"]);
    expect(result?.share).toBeCloseTo(
      (35.7 * youTrend.sampleSize +
        40.7 * onlyNumbers.sampleSize +
        27 * swgDeposit.sampleSize) /
        (youTrend.sampleSize + onlyNumbers.sampleSize + swgDeposit.sampleSize),
    );
    expect(unexpressedVoteAverage([youTrend], latest)).toBeUndefined();
  });
  it("uses only the most recent fieldwork per pollster in the current window", () => {
    const data = partyPolling.get("it-ir-04");
    const date = nationalPolling.polls
      .map((poll) => poll.publishedAt)
      .sort()
      .at(-1)!;
    const newest = nationalPolling.polls
      .filter((poll) => poll.fieldworkEnd >= pollingWindowStart(date))
      .toSorted(
        (a, b) =>
          b.fieldworkEnd.localeCompare(a.fieldworkEnd) ||
          b.publishedAt.localeCompare(a.publishedAt) ||
          b.documentId - a.documentId,
      )
      .filter(
        (poll, index, list) =>
          list.findIndex(({ pollster }) => pollster === poll.pollster) ===
          index,
      );
    const votes = newest.flatMap((poll) =>
      poll.results
        .filter((row) => row.partyId === "it-ir-04")
        .map(({ share }) => ({
          share,
          sampleSize: poll.sampleSize,
          documentId: poll.documentId,
        })),
    );
    const expectedShare =
      votes.reduce((sum, poll) => sum + poll.sampleSize * poll.share, 0) /
      votes.reduce((sum, poll) => sum + poll.sampleSize, 0);
    expect(data?.current.date).toBe(date);
    expect(data?.current.share).toBeCloseTo(expectedShare);
    expect(data?.current.documents).toEqual(
      votes.map(({ documentId }) => documentId).sort((a, b) => a - b),
    );
    expect(data?.trend.length).toBeGreaterThan(1);
  });

  it("keeps joint lists out of individual shares and keeps single observations out of the trend line", () => {
    expect(partyPolling.get("it-ir-13")).toBeUndefined();
    expect(partyPolling.get("it-ir-44")).toBeUndefined();
    const jointlyReported = nationalPolling.polls.flatMap((poll) =>
      poll.results.filter((row) =>
        /azione.*centro|centro.*azione/i.test(row.label),
      ),
    );
    expect(jointlyReported.length).toBeGreaterThan(0);
    expect(jointlyReported.every((row) => row.partyId === undefined)).toBe(
      true,
    );
  });

  it("uses the same averages at each publication date and keeps unmeasured parties absent", () => {
    const dates = [
      ...new Set(nationalPolling.polls.map((poll) => poll.publishedAt)),
    ].sort();
    expect(partyPollingTimeline.map(({ date }) => date)).toEqual(dates);
    for (const [partyId, average] of partyPolling) {
      expect(partyPollingTimeline.at(-1)?.shares[partyId]).toBe(
        average.current.share,
      );
      for (const point of average.trend) {
        expect(
          partyPollingTimeline.find(({ date }) => date === point.date)?.shares[
            partyId
          ],
        ).toBe(point.share);
      }
    }
    expect(partyPollingTimeline[0].shares["it-ir-05"]).toBeUndefined();
  });
});

describe("Local polling analytics", () => {
  const defaultAnalytics = pollingAnalytics([]);
  const template = nationalPolling.polls[0];
  const partyId = "it-ir-04";
  const prepared = {
    ...template,
    documentId: 900000001,
    pollster: "Local polling fixture",
    sampleSize: 1200,
    results: [
      { label: "Fratelli d’Italia", partyId, share: 70 },
      { label: "Altre liste", share: 30 },
    ],
  };

  it("affects historical estimates and counts each added deposit once", () => {
    const publishedAt = pollingWindowStart(defaultAnalytics.latest);
    const fieldworkEnd = new Date(Date.parse(publishedAt) - 86_400_000)
      .toISOString()
      .slice(0, 10);
    const old = {
      ...prepared,
      publishedAt,
      fieldworkStart: fieldworkEnd,
      fieldworkEnd,
    };
    const analytics = pollingAnalytics([old, old, template]);

    expect(analytics.averages.get(partyId)?.current).toEqual(
      defaultAnalytics.averages.get(partyId)?.current,
    );
    expect(
      analytics.annual.summaries
        .get(partyId)
        ?.trend.find(({ date }) => date === publishedAt)?.documents,
    ).toContain(old.documentId);
    expect(
      analytics.insights.monthlyPublications.reduce(
        (total, { count }) => total + count,
        0,
      ),
    ).toBe(
      pollInsights.monthlyPublications.reduce(
        (total, { count }) => total + count,
        0,
      ) + 1,
    );
  });

  it("uses an eligible survey inside the window in both the latest average and the institute comparison", () => {
    const recent = {
      ...prepared,
      publishedAt: defaultAnalytics.latest,
      fieldworkStart: defaultAnalytics.latest,
      fieldworkEnd: defaultAnalytics.latest,
    };
    const analytics = pollingAnalytics([recent]);
    const inputs = [...pollInsights.latestByPollster, recent].flatMap((poll) =>
      poll.results
        .filter((result) => result.partyId === partyId)
        .map(({ share }) => ({ share, weight: poll.sampleSize })),
    );
    const share =
      inputs.reduce((total, input) => total + input.share * input.weight, 0) /
      inputs.reduce((total, input) => total + input.weight, 0);

    expect(analytics.averages.get(partyId)?.current.share).toBeCloseTo(share);
    expect(analytics.annual.timeline.at(-1)?.shares[partyId]).toBeCloseTo(
      share,
    );
    expect(analytics.insights.latestByPollster).toContain(recent);
  });
});

it("uses the validated SWG release before deposit and counts the official edition once after import", () => {
  const source = sourceSurveySchema.parse({
    documentId: -1,
    title: swg.title,
    pollster: "SWG",
    commissioner: "TG La7",
    mode: swg.mode,
    sampleSize: swg.sampleSize,
    questionType: "party-vote-in-coalition-scenario",
    fieldworkStart: swg.fieldworkStart,
    fieldworkEnd: swg.fieldworkEnd,
    publishedAt: swg.publishedAt.slice(0, 10),
    nonExpressedShare: swg.nonExpressedShare,
    publicationUrl: swg.url,
    results: swg.results,
    sourcePublication: {
      series: "swg-la7-national",
      channel: "la7",
      validatedAt: "2026-12-08T09:00:00+01:00",
    },
  });
  const before = calculationInputs(nationalPolling, nationalHistory, [source]);
  const average = before.analytics.averages.get("it-ir-04")?.current;
  expect(before.analytics.latest).toBe("2026-12-07");
  expect(average?.documents).toContain(-1);
  expect(
    before.analytics.insights.latestByPollster.filter(
      ({ pollster }) => pollster === "SWG",
    ),
  ).toEqual([source]);
  const unexpressed = unexpressedVoteAverage(
    before.analytics.currentPolls,
    before.analytics.latest,
  );
  expect(unexpressed?.pollsters).toEqual(["Only Numbers", "SWG", "YouTrend"]);
  expect(unexpressed?.share).toBeCloseTo(34.5871);
  expect(
    before.analytics.annual.timeline.at(-1)?.shares["it-ir-04"],
  ).toBeCloseTo(average!.share);
  expect(before.analytics.averages.get("it-ir-04")?.trend.at(-1)?.date).toBe(
    "2026-12-07",
  );

  const { sourcePublication, ...fields } = source;
  const archived = surveySchema.parse({
    ...fields,
    documentId: 900000001,
    pdfSha256: "a".repeat(64),
  });
  const linked = {
    ...source,
    sourcePublication: { ...sourcePublication, depositId: archived.documentId },
  };
  const after = calculationInputs(nationalPolling, nationalHistory, [
    linked,
    archived,
  ]);
  expect(after.history.polls.some(({ documentId }) => documentId === -1)).toBe(
    false,
  );
  expect(after.analytics.averages.get("it-ir-04")?.current.documents).toContain(
    archived.documentId,
  );
  expect(after.analytics.averages.get("it-ir-04")?.current.share).toBeCloseTo(
    average!.share,
  );
  expect(
    unexpressedVoteAverage(
      after.analytics.currentPolls,
      after.analytics.latest,
    ),
  ).toEqual(unexpressed);
});

describe("Italian annual party comparison", () => {
  it("extends a single recent estimate with distinct historical observations", () => {
    const historical =
      annualPartyPolling.summaries.get("it-ir-05")?.trend ?? [];
    const recent = historical.slice(-1);
    const trend = partyAverageTrend("it-ir-05", recent);
    expect(trend).toEqual(
      historical.filter(({ date }) => date >= annualPartyPolling.range.start),
    );
    expect(trend.at(-1)).toBe(recent[0]);

    const leadingTrend = partyPolling.get("it-ir-04")?.trend ?? [];
    expect(partyAverageTrend("it-ir-04", leadingTrend)).toBe(leadingTrend);
  });

  it("uses real observations across all 12 months and retains the latest average", () => {
    const end = partyPollingTimeline.at(-1)!.date;
    expect(annualPartyPolling.range).toEqual(pollDateRange(end, 12));
    const observations = annualPartyPolling.timeline;
    const coveredMonths = new Set(
      observations
        .filter(({ shares }) => shares["it-ir-04"] !== undefined)
        .map(({ date }) => date.slice(0, 7)),
    );
    expect(coveredMonths.size).toBeGreaterThan(0);
    expect(
      observations.every(
        ({ date }) => date >= annualPartyPolling.range.start && date <= end,
      ),
    ).toBe(true);
    expect(observations.at(-1)).toEqual(partyPollingTimeline.at(-1));
  });

  it("uses only publication dates during August", () => {
    const augustDates = annualPartyPolling.timeline
      .map(({ date }) => date)
      .filter((date) => date.startsWith("2026-08-"));
    expect(augustDates).toEqual(
      ["2026-08-03", "2026-08-31"].filter(
        (date) => date >= annualPartyPolling.range.start,
      ),
    );
  });

  it("clamps comparison periods to the last day of the starting month", () => {
    expect(pollDateRange("2024-05-31", 3)).toEqual({
      start: "2024-02-29",
      end: "2024-05-31",
    });
    expect(pollDateRange("2026-12-02", 6).start).toBe("2026-06-02");
  });

  it("derives insights from eligible reports and distinct publication counts", () => {
    expect(
      Date.parse(annualPartyPolling.range.end) -
        Date.parse(pollInsights.previousDate),
    ).toBe(30 * 86_400_000);
    expect(
      pollInsights.latestByPollster
        .filter((poll) =>
          poll.results.some((row) => row.partyId === "it-ir-04"),
        )
        .map(({ documentId }) => documentId)
        .sort((a, b) => a - b),
    ).toEqual(partyPolling.get("it-ir-04")?.current.documents);
    expect(pollInsights.monthlyPublications).toHaveLength(13);
    const latestMonth = annualPartyPolling.range.end.slice(0, 7);
    expect(pollInsights.monthlyPublications.at(-1)).toEqual({
      date: `${latestMonth}-01`,
      count: nationalPolling.polls.filter(({ publishedAt }) =>
        publishedAt.startsWith(latestMonth),
      ).length,
    });
  });
});
