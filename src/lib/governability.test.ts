import { describe, expect, it } from "vitest";
import { ballotLeader, governabilityWinner } from "./governability";

function ballot(left: number, right: number) {
  return [
    { id: "centre-left", share: left },
    { id: "centre-right", share: right },
    { id: "other", share: 100 - left - right },
  ];
}

describe("governability bonus", () => {
  it("goes to the same national leader at or above 42% in each chamber", () => {
    expect(governabilityWinner(ballot(46.3, 42.9), ballot(42, 40))?.id).toBe(
      "centre-left",
    );
  });

  it("requires the threshold in both chambers and the same leader", () => {
    expect(
      governabilityWinner(ballot(46, 43), ballot(41.9, 40)),
    ).toBeUndefined();
    expect(governabilityWinner(ballot(46, 43), ballot(43, 46))).toBeUndefined();
  });

  it("cannot identify the leader from a tie or a large undisclosed remainder", () => {
    expect(ballotLeader(ballot(43, 43))).toBeUndefined();
    expect(ballotLeader(ballot(35, 29))).toBeUndefined();
  });

  it("uses the source shares at the threshold before display normalisation", () => {
    const source = [
      { id: "centre-left", share: 41.99 },
      { id: "centre-right", share: 39.9 },
      { id: "other", share: 18 },
    ];
    expect(governabilityWinner(source, ballot(44, 40))).toBeUndefined();
  });
});
