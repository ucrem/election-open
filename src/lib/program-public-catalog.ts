import { hasDocumentedPartyActivity } from "./party-activity";
import { programActorKey, type ProgramCatalog } from "./program-catalog";

export function publicCatalog(catalog: ProgramCatalog): ProgramCatalog {
  return {
    ...catalog,
    records: catalog.records.filter(
      (record) =>
        record.scope !== "party" ||
        hasDocumentedPartyActivity(programActorKey(record)),
    ),
  };
}
