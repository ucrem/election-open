export const partyAlignmentGroups = [
  "left",
  "centre",
  "right",
  "cross-spectrum",
  "unknown",
] as const;

export type PartyAlignmentGroup = (typeof partyAlignmentGroups)[number];

export function orientationGroup(
  area: "left" | "centre" | "right" | "unclassified",
) {
  return area === "unclassified" ? ("unknown" as const) : area;
}
