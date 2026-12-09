import { expect, it } from "vitest";
import {
  pauseClock,
  previewWindows,
  publicationPaused,
} from "./publication-policy.mjs";

const window = {
  startsAt: "2027-03-27T00:00:00+01:00",
  endsAt: "2027-04-11T23:00:00+02:00",
  source:
    "https://www.agcom.it/competenze/media/par-condicio/sondaggi-politico-elettorali",
};

it("uses an inclusive start and exclusive close across the Rome clock change", () => {
  const startsAt = Date.parse(window.startsAt);
  const endsAt = Date.parse(window.endsAt);
  expect(
    [startsAt - 1, startsAt, endsAt - 1, endsAt].map((now) =>
      publicationPaused([window], false, now),
    ),
  ).toEqual([false, true, true, false]);
  expect(publicationPaused([], true, endsAt)).toBe(true);
});

it("accepts simulated clocks and windows only in preview", () => {
  const fixture = {
    ELECTIONOPEN_PREVIEW_PAUSE_WINDOW: JSON.stringify(window),
    ELECTIONOPEN_PREVIEW_PAUSE_CLOCK: window.startsAt,
  };
  expect(previewWindows([], { ...fixture, VERCEL_ENV: "production" })).toEqual(
    [],
  );
  const preview = { ...fixture, VERCEL_ENV: "preview" };
  expect(previewWindows([], preview)).toEqual([window]);
  expect(pauseClock(preview)).toBe(Date.parse(window.startsAt));
});
