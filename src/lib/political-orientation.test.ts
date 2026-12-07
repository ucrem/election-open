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
