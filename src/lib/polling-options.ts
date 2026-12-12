import { electoralLists } from "./electoral-lists";
import { politicalMacroarea } from "./political-orientation-register";
import { partyProfiles, partySymbol } from "./party-profiles";
import { partyRegister } from "./party-register";

export const pollingOptions = [
  ...partyRegister.parties.map(({ id, name, statuteUrl }) => ({
    id,
    name: partyProfiles[id]?.name ?? name,
    logo: partySymbol(id, statuteUrl).logo,
    macroarea: politicalMacroarea(id),
  })),
  ...Object.entries(electoralLists).flatMap(([id, list]) =>
    list
      ? [
          {
            id,
            name: list.name,
            logo: list.logo,
            macroarea: politicalMacroarea(id),
          },
        ]
      : [],
  ),
];
