import { expect, it } from "vitest";
import { getPartyAlignment } from "./party-details";
import { partyOrientations } from "./political-orientation";
import { getPartyRelationships } from "./party-relationships";

it.each(["it-ir-03", "it-ir-47"])(
  "preserves coalition evidence without assigning an ideology to %s",
  (id) => {
    const evidence = getPartyRelationships(id);
    expect(evidence.coalition.status).toBe("verified");
    expect(evidence.majority.status).toBe("unknown");
    expect(getPartyAlignment(id)).toBeUndefined();
    expect(partyOrientations[id]).toBeUndefined();
  },
);

it("uses the M5S declaration as dated orientation evidence", () => {
  const id = "it-ir-63";
  const evidence = getPartyRelationships(id);
  expect(evidence.ideology.status).toBe("verified");
  expect(evidence.coalition.status).toBe("verified");
  expect(evidence.majority.status).toBe("unknown");
  expect(getPartyAlignment(id)?.position).toBe("independent-progressive");
  if (evidence.ideology.status !== "verified")
    throw new Error("Missing orientation");
  expect(partyOrientations[id]).toMatchObject({
    bloc: "left",
    validFrom: evidence.ideology.observedOn,
    source: evidence.ideology.source,
  });
});
