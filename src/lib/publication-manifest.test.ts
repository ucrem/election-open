import { expect, it } from "vitest";
import current from "../../public/data/v1/it/national-polls.json";
import history from "../../public/data/v1/it/national-polls-history.json";
import projection from "../../public/data/v1/it/municipal-projection-summary.json";
import assets from "../../data/it/publication-static-assets.json";
import {
  publicationJson,
  publicationManifest,
  sha256,
} from "./publication-manifest.mjs";

const inputs = {
  current,
  history: { ...history, polls: [...history.polls, ...current.polls] },
  projection,
  generatedAt: "2026-12-09T20:00:00.000Z",
  commit: null,
  mode: "static" as const,
  hashes: {
    ...assets,
    "national-polls.json": sha256(publicationJson(current)),
    "national-polls-history.json": sha256(publicationJson(history)),
    "programs.json": "1".repeat(64),
  },
};

it("canonicalizes objects and keeps artifact identity stable across rebuilds", () => {
  expect(publicationJson({ b: 2, a: 1 })).toBe(publicationJson({ a: 1, b: 2 }));
  const first = publicationManifest(inputs);
  expect(first.publicationId).toBe(
    publicationManifest({ ...inputs, generatedAt: "later" }).publicationId,
  );
  expect(first.projectionInput.documentIds).toEqual(projection.polls);
  expect(first.dependencies.simulator).toContain(
    "municipal-projection-summary.json",
  );
  expect(
    publicationManifest({
      ...inputs,
      hashes: { ...inputs.hashes, "programs.json": "2".repeat(64) },
    }).publicationId,
  ).not.toBe(first.publicationId);
});

it("rejects orphan projection inputs or a missing digest before activation", () => {
  expect(() =>
    publicationManifest({
      ...inputs,
      current: { ...current, polls: current.polls.slice(-1) },
      history: { ...history, polls: current.polls.slice(-1) },
    }),
  ).toThrow(/projection inputs/);
  expect(() =>
    publicationManifest({
      ...inputs,
      hashes: { ...inputs.hashes, "municipal-projection.json.gz": "" },
    }),
  ).toThrow(/digest/);
});
