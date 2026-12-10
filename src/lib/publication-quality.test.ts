import { describe, expect, it } from "vitest";
import programs from "../../public/data/v1/it/programs.json";
import {
  calculationInputs,
  nationalHistory,
  nationalPolling,
} from "./party-polling";
import {
  assertPublicationQuality,
  checkPublicationDocuments,
} from "./publication-quality";
import { programCatalogSchema } from "./program-catalog";

const { current, history } = calculationInputs(
  nationalPolling,
  nationalHistory,
  [],
);
const documents = {
  current,
  history,
  programs: programCatalogSchema.parse(programs),
};

describe("publication data quality", () => {
  it("accepts the checked-in catalog and corrected polling snapshots", () => {
    expect(() => assertPublicationQuality(documents)).not.toThrow();
  });

  it("blocks publication when any current ballot differs from the archived ballot", () => {
    const [poll, ...remaining] = current.polls;
    const inconsistent = {
      ...documents,
      current: {
        ...current,
        polls: [{ ...poll, sampleSize: poll.sampleSize + 1 }, ...remaining],
      },
    };
    expect(() => assertPublicationQuality(inconsistent)).toThrow(
      /currentMembership/,
    );
  });

  it("rejects a third fieldwork date for a corrected archived deposit", () => {
    const tampered = history.polls.map((poll) =>
      poll.documentId === 13730
        ? { ...poll, fieldworkEnd: "2025-12-07" }
        : poll,
    );
    const checks = checkPublicationDocuments({
      ...documents,
      history: { ...history, polls: tampered },
    });
    expect(checks.pollingSchema).toBe(true);
    expect(checks.rectifiedFieldwork).toBe(false);
  });

  it("detects the same deposit in a direct-source and official ballot", () => {
    const poll = history.polls.find((row) => row.documentId > 0)!;
    const duplicate = {
      ...poll,
      pdfSha256: undefined,
      documentId: -100,
      publicationUrl: "https://example.org/poll",
      sourcePublication: {
        series: "fixture",
        channel: "fixture",
        validatedAt: "2026-12-10T00:00:00Z",
        depositId: poll.documentId,
      },
    };
    const checks = checkPublicationDocuments({
      ...documents,
      history: { ...history, polls: [...history.polls, duplicate] },
    });
    expect(checks.distinctDeposits).toBe(false);
  });
});
