import { expect, test } from "vitest";
import snapshot from "../../public/data/v1/it/programs.json";
import { programCatalogSchema } from "./program-catalog";
import { publicProgramReview } from "./program-document-review";

test("documentary status applies only to the examined revision", () => {
  const { records } = programCatalogSchema.parse(snapshot);
  const known = records.find(({ id }) => id === "pd-sanita-pubblica")!;
  expect(publicProgramReview(known)).toEqual({
    status: "verified",
    date: "2026-12-10",
  });
  expect(
    publicProgramReview({
      ...known,
      summary: { ...known.summary, en: "A new claim" },
    }),
  ).toEqual({ status: "in-review" });
  const total = records.reduce<Record<string, number>>((counts, record) => {
    const { status } = publicProgramReview(record);
    counts[status] = (counts[status] ?? 0) + 1;
    return counts;
  }, {});
  expect(total).toEqual({
    "in-review": 265,
    partial: 14,
    verified: 126,
    unavailable: 1,
  });
});
