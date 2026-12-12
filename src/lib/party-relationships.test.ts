import { expect, it } from "vitest";
import { getPartyDetails } from "./party-details";
import { getPartyRelationships } from "./party-relationships";

it.each(["it-ir-03", "it-ir-47"])(
  "preserves coalition evidence alongside the classification of %s",
  (id) => {
    const evidence = getPartyRelationships(id);
    expect(evidence.coalition.status).toBe("verified");
    expect(evidence.majority.status).toBe("unknown");
    expect(getPartyDetails(id, "").macroarea).toBe("centre");
  },
);

it("uses independent evidence for the M5S classification and retains its declaration", () => {
  const id = "it-ir-63";
  const evidence = getPartyRelationships(id);
  expect(evidence.ideology.status).toBe("verified");
  expect(evidence.coalition.status).toBe("verified");
  expect(evidence.majority.status).toBe("unknown");
  const { macroarea, declaration, orientationSources } = getPartyDetails(
    id,
    "",
  );
  expect(macroarea).toBe("left");
  expect(declaration).toMatchObject({
    observedOn: "2026-10-19",
    text: { it: "Progressista indipendente", en: "Independent progressive" },
  });
  expect(orientationSources.some(({ kind }) => kind === "expert-survey")).toBe(
    true,
  );
});
