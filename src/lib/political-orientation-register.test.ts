import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import replay from "../../docs/revisione-orientamenti-2026-12-12/diff-storico.json";
import { getPartyDetails } from "./party-details";
import { partyRegister } from "./party-register";
import { pollingSchema } from "./party-polling";
import { politicalOrientation } from "./political-orientation";
import {
  nationalMacroarea,
  orientationAt,
  orientationBallotId,
  currentPoliticalMacroareas,
  politicalMacroarea,
  orientationRegister,
  orientationSubject,
} from "./political-orientation-register";

it("keeps the registered parties, directory, program filters and chart on the same rules", () => {
  const day = orientationRegister.reviewedOn;
  for (const { id, statuteUrl } of partyRegister.parties) {
    expect(orientationSubject(id).declaration).toBeDefined();
    const entry = orientationAt(id, day, "party");
    expect(entry?.sources.length).toBeGreaterThan(0);
    const area = nationalMacroarea(entry);
    expect(getPartyDetails(id, statuteUrl).macroarea).toBe(area);
    expect(politicalMacroarea(id)).toBe(area);
    expect(currentPoliticalMacroareas[id]).toBe(area);
    expect(
      orientationAt(orientationBallotId({ partyId: id, label: "" }), day),
    ).toBe(entry);
  }
  expect(orientationAt("avs", day, "joint-list")?.macroarea).toBe("left");
  expect(orientationAt("it-ir-44", day, "joint-list")).toBeUndefined();
  expect(
    orientationBallotId({ partyId: "centrodestra", label: "Centrodestra" }),
  ).toBeUndefined();
  expect(orientationBallotId({ label: "Altri centrodestra" })).toBeUndefined();
  expect(orientationBallotId({ label: "Il Centro di Calenda" })).toBe(
    "azione-centro",
  );
});

it("distinguishes Lega Nord, LSP and their observational periods", () => {
  expect(orientationSubject("it-ir-11").ches2024Unit).toBeUndefined();
  expect(orientationSubject("it-ir-41").ches2024Unit).toBe(811);
  expect(orientationAt("it-ir-11", "2014-12-31")?.validity.basis).toBe(
    "observation-window",
  );
  expect(orientationAt("it-ir-11", "2026-12-08")).toMatchObject({
    macroarea: "right",
    family: "Destra regionalista e autonomista",
  });
  expect(orientationAt("it-ir-41", "2026-12-08")?.macroarea).toBe("right");
  expect(orientationRegister.introducedOn).toBe("2026-12-12");
});

it.each(["it-ir-25", "it-ir-56"])(
  "separates the centrist classification from the centre-right alignment for %s",
  (id) => {
    const party = getPartyDetails(id, "");
    expect(party.macroarea).toBe("centre");
    expect(party.electoralAlignment?.text.en).toContain("Centre-right");
  },
);

const archivedInput = process.env.ELECTIONOPEN_ORIENTATION_INPUTS;
it.skipIf(!archivedInput)(
  "matches the independent Python replay on 253 days",
  () => {
    function polls(file: string) {
      const path = join(archivedInput!, file);
      return pollingSchema
        .parse(JSON.parse(readFileSync(path, "utf8")))
        .polls.filter(
          ({ averagePolicy }) => (averagePolicy ?? "eligible") === "eligible",
        );
    }
    const current = polls("national-polls.json");
    const history = polls("national-polls-history.json");
    expect(Object.keys(replay.days)).toHaveLength(253);
    for (const [day, expected] of Object.entries(replay.days)) {
      const result = politicalOrientation(
        day === replay.asOf ? current : history,
        day,
      );
      expect(result).toBeDefined();
      const actual = new Map<string, number>(
        result?.shares.map(({ id, share }) => [id, share]),
      );
      expect(
        replay.areas.map((area) => actual.get(area)),
        day,
      ).toEqual(expected.candidate);
    }
  },
);
