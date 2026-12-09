import { describe, expect, it } from "vitest";
import ledger from "../../public/data/v1/it/poll-rectifications.json";
import {
  nationalHistory,
  calculationInputs,
  nationalPolling,
} from "./party-polling";
import { applyPollRectifications } from "./poll-rectifications";

describe("verified historical fieldwork dates", () => {
  it("uses the corrected date for every audited deposit in the checked-in archive", () => {
    expect(ledger.corrections).toHaveLength(45);
    for (const entry of ledger.corrections) {
      expect(
        nationalHistory.polls.find(
          (poll) => poll.documentId === entry.documentId,
        )?.fieldworkEnd,
      ).toBe(entry.value);
    }
  });

  it("recalculates the same history against an already seeded database", () => {
    const dates = new Map(
      ledger.corrections.map((c) => [c.documentId, c.previousValue]),
    );
    const old = {
      ...nationalHistory,
      polls: nationalHistory.polls.map((row) => ({
        ...row,
        fieldworkEnd: dates.get(row.documentId) ?? row.fieldworkEnd,
      })),
    };
    const corrected = calculationInputs(nationalPolling, old, []);
    expect(corrected.history).toEqual(
      calculationInputs(nationalPolling, nationalHistory, []).history,
    );
    expect(corrected.analytics.annual.timeline).toEqual(
      calculationInputs(nationalPolling, nationalHistory, []).analytics.annual
        .timeline,
    );
    expect(
      corrected.analytics.annual.timeline.find(
        (point) => point.date === "2026-02-09",
      )?.shares["it-ir-63"],
    ).toBeCloseTo(12.5425, 4);
  });

  it("preserves a revised edition with a date outside the audited before and after pair", () => {
    const newer = { documentId: 13857, fieldworkEnd: "2026-02-08" };
    expect(applyPollRectifications([newer])[0]).toBe(newer);
  });
});
