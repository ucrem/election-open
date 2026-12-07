import { electoralLists } from "./electoral-lists";
import { getPartyDetails } from "./party-details";
import { partyProfiles, partySymbol } from "./party-profiles";
import { partyRegister } from "./party-register";

export const pollingOptions = [
  ...partyRegister.parties.map(({ id, name, statuteUrl }) => ({
    id,
    name: partyProfiles[id]?.name ?? name,
    logo: partySymbol(id, statuteUrl).logo,
    alignment: getPartyDetails(id, statuteUrl).alignment?.position,
  })),
  ...Object.entries(electoralLists).flatMap(([id, list]) =>
    list
      ? [{ id, name: list.name, logo: list.logo, alignment: list.bloc }]
      : [],
  ),
];
