import register from "../../data/it/electoral-lists.json";

type Bloc = "left" | "centre" | "right";

type ElectoralList = {
  name: string;
  validFrom: string;
  validThrough?: string;
  source: string;
  logo?: string;
  logoSource?: string;
  aliases: string[];
  bloc: Bloc;
};

export const electoralLists: Partial<Record<string, ElectoralList>> =
  register as Record<string, ElectoralList>;

export function normalizeLabel(label: string) {
  return label
    .normalize("NFKD")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function ballotOptionId(
  row: { partyId?: string; label: string },
  fieldworkEnd: string,
) {
  if (row.partyId) return row.partyId;
  const alias = normalizeLabel(row.label);
  return Object.entries(electoralLists).find(
    ([, list]) =>
      list &&
      list.validFrom <= fieldworkEnd &&
      (!list.validThrough || fieldworkEnd <= list.validThrough) &&
      list.aliases.includes(alias),
  )?.[0];
}
