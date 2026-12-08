import register from "../../data/it/electoral-lists.json";
import { partyProfiles } from "./party-profiles";
import { partyRegister } from "./party-register";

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

const sourcePartyNames = new Map([
  ...partyRegister.parties.map(
    ({ id, name }) => [normalizeLabel(name), id] as const,
  ),
  ...Object.entries(partyProfiles).flatMap(([id, profile]) =>
    profile ? [[normalizeLabel(profile.name), id] as const] : [],
  ),
  ["FDI", "it-ir-04"],
  ["FI", "it-ir-20"],
  ["PD", "it-ir-29"],
  ["M5S", "it-ir-63"],
  ["FN", "it-ir-78"],
  ["LEGAITALIAFEDERALE", "it-ir-41"],
  ["AVANTIPSI", "it-ir-05"],
]);

export function sourcePartyId(label: string) {
  return sourcePartyNames.get(normalizeLabel(label));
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
