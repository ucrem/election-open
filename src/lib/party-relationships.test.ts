import { expect, it } from "vitest";
import { getPartyAlignment } from "./party-details";
import { partyOrientations } from "./political-orientation";
import { getPartyRelationships } from "./party-relationships";

it.each(["it-ir-03", "it-ir-47", "it-ir-63"])(
  "preserves coalition evidence without assigning an ideology to %s",
  (id) => {
    const evidence = getPartyRelationships(id);
    expect(evidence.coalition.status).toBe("verified");
    expect(evidence.majority.status).toBe("unknown");
    expect(getPartyAlignment(id)).toBeUndefined();
    expect(partyOrientations[id]).toBeUndefined();
  },
);
