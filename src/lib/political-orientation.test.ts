import { describe, expect, it } from "vitest";
import {
  currentPollCutoff,
  nationalPolling,
  partyPolling,
  selectCoalitionPoll,
} from "./party-polling";
import { ballotOptionId } from "./electoral-lists";
import { politicalOrientation } from "./political-orientation";

describe("Italian polling options and political orientation", () => {
  it("reports the AVS ballot under one list ID and respects its date range", () => {
    expect(ballotOptionId({ label: "Verdi e Sinistra" }, "2026-12-01")).toBe(
      "avs",
    );
    expect(
      ballotOptionId({ label: "Verdi e Sinistra" }, "2022-09-24"),
    ).toBeUndefined();
    expect(partyPolling.get("avs")?.current.share).toBeGreaterThan(0);
  });

  it("retains residuals on the expressed-vote base and requires two canonical pollsters", () => {
    const result = politicalOrientation(
      nationalPolling.polls,
      currentPollCutoff,
    );
    expect(
      result?.shares.find(({ id }) => id === "unclassified")?.share,
    ).toBeGreaterThan(0);
    expect(
      result?.shares.reduce((total, { share }) => total + share, 0),
    ).toBeCloseTo(100);
    const source = nationalPolling.polls.find(
      (poll) => poll.pollster === "YouTrend",
    )!;
    const sameInstitute = {
      ...source,
      documentId: 99999,
      pollster: "Quorum / YouTrend",
    };
    expect(
      politicalOrientation([source, sameInstitute], source.publishedAt),
    ).toBeUndefined();
  });

  it("uses documented alignments for individually polled parties in the November window", () => {
    const source = nationalPolling.polls[0]!;
    const date = "2026-11-24";
    const ballot = {
      ...source,
      fieldworkStart: date,
      fieldworkEnd: date,
      publishedAt: date,
      results: [
        { partyId: "it-ir-05", label: "Avanti PSI", share: 15 },
        { partyId: "it-ir-56", label: "Noi Moderati", share: 10 },
        { partyId: "it-ir-74", label: "Partito Liberaldemocratico", share: 15 },
        { partyId: "it-ir-78", label: "Futuro Nazionale", share: 20 },
        { label: "Altri", share: 40 },
      ],
    };
    const result = politicalOrientation(
      [
        { ...ballot, pollster: "SWG" },
        { ...ballot, pollster: "YouTrend" },
      ],
      date,
    );
    expect(result?.shares).toEqual([
      { id: "unclassified", share: 40 },
      { id: "right", share: 30 },
      { id: "left", share: 15 },
      { id: "centre", share: 15 },
    ]);
  });

  it("uses dated Forza Italia and League classifications without discarding votes", () => {
    const source = nationalPolling.polls[0]!;
    function shares(date: string) {
      const ballot = {
        ...source,
        fieldworkStart: date,
        fieldworkEnd: date,
        publishedAt: date,
        results: [
          { partyId: "it-ir-20", label: "Forza Italia", share: 10 },
          { partyId: "it-ir-41", label: "Lega", share: 15 },
          { label: "Altri", share: 75 },
        ],
      };
      return Object.fromEntries(
        politicalOrientation(
          [
            { ...ballot, pollster: "SWG" },
            { ...ballot, pollster: "YouTrend" },
          ],
          date,
        )!.shares.map(({ id, share }) => [id, share]),
      );
    }
    expect(shares("2026-08-31")).toMatchObject({
      right: 25,
      centre: 0,
      unclassified: 75,
    });
    expect(shares("2026-10-31")).toMatchObject({
      right: 15,
      centre: 10,
      unclassified: 75,
    });
    expect(shares("2026-11-01")).toMatchObject({
      right: 0,
      centre: 10,
      unclassified: 90,
    });
  });

  it("excludes coalition questions before publication and after the inclusive window", () => {
    const source = nationalPolling.polls.find((poll) => poll.coalitionBallot)!;
    const limit = (days: number) =>
      new Date(Date.parse(source.fieldworkEnd) + days * 86_400_000)
        .toISOString()
        .slice(0, 10);
    expect(selectCoalitionPoll([source], limit(-1))).toBeUndefined();
    expect(selectCoalitionPoll([source], limit(20))).toBe(source);
    expect(selectCoalitionPoll([source], limit(21))).toBeUndefined();
  });
});
