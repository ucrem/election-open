export const partyAlignmentGroups = [
  "left",
  "centre",
  "right",
  "cross-spectrum",
  "unknown",
] as const;

export type PartyAlignmentGroup = (typeof partyAlignmentGroups)[number];

export const groupByPartyAlignment = {
  left: "left",
  "centre-left": "left",
  "independent-progressive": "left",
  centre: "centre",
  "centre-right": "right",
  right: "right",
  "cross-spectrum": "cross-spectrum",
} as const satisfies Record<string, PartyAlignmentGroup>;
