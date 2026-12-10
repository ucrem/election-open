import { describe, expect, it, vi } from "vitest";
import { dashboardProjection, fitNationalTotals } from "./dashboard-projection";
import { fittedMunicipalVotes } from "./projection-fit";
import data from "../../public/data/v1/it/national-polls.json";
import type { Survey } from "./party-polling";

describe("versioned territorial preview", () => {
  it("balances the same historical ballot totals and preserves a zero-valued target", () => {
    const rows = [
      [100, 70, 30, 60, 0],
      [20, 2, 18, 19, 0],
      [200, 150, 50, 180, 0],
    ];
    const targets = [0.47, 0.41, 0.12, 0];
    const fit = fitNationalTotals(targets, rows, 2);
    const fitted = rows.map((row) => fittedMunicipalVotes(row, fit));
    const withNoProxy = rows.map(([total, a, b, _, c]) => [total, a, b, 0, c]);
    expect(fitted).toEqual(
      withNoProxy.map((row) => fittedMunicipalVotes(row, fit)),
    );
    fitted.forEach((v, i) => {
      expect(v.every((value) => Number.isFinite(value) && value >= 0)).toBe(
        true,
      );
      expect(v.reduce((sum, value) => sum + value, 0)).toBeCloseTo(
        rows[i][0],
        8,
      );
      expect(v[3]).toBe(0);
    });
    targets.forEach((share, j) => {
      const observed = fitted.reduce((total, row) => total + row[j], 0);
      expect(Math.abs(observed - 320 * share)).toBeLessThan(0.01);
    });
  });
  it("activates only in Preview with the explicit version enabled", () => {
    try {
      const poll = data.polls.at(-1) as Survey;
      vi.stubEnv("ELECTIONOPEN_TERRITORIAL_MODEL", "hybrid-swing-v1");
      vi.stubEnv("VERCEL_ENV", "production");
      const original = dashboardProjection([poll], poll.publishedAt);
      expect(original.modelVersion).toBeUndefined();
      vi.stubEnv("VERCEL_ENV", "preview");
      const candidate = dashboardProjection([poll], poll.publishedAt);
      expect(candidate.modelVersion).toBe("hybrid-swing-v1");
      expect(candidate.targets).toEqual(original.targets);
      expect(candidate.provinces).not.toEqual(original.provinces);
      expect(Object.keys(candidate.provinces)).toEqual(
        Object.keys(original.provinces),
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
