import ledger from "../../public/data/v1/it/poll-rectifications.json";
import { pollingSchema, type PollingSnapshot } from "./party-polling";
import { programCatalogSchema, type ProgramCatalog } from "./program-catalog";
import { publicationJson } from "./publication-manifest.mjs";

type Documents = {
  current: PollingSnapshot;
  history: PollingSnapshot;
  programs: ProgramCatalog;
};

export function checkPublicationDocuments({
  current,
  history,
  programs,
}: Documents) {
  const historical = new Map(
    history.polls.map((poll) => [poll.documentId, poll]),
  );
  const deposits = history.polls.flatMap((poll) => {
    const deposit = poll.sourcePublication?.depositId ?? poll.documentId;
    return deposit > 0 ? [deposit] : [];
  });
  const correctedDateConflicts = ledger.corrections.filter(
    ({ documentId, previousValue }) =>
      historical.get(documentId)?.fieldworkEnd === previousValue,
  );
  return {
    pollingSchema:
      pollingSchema.safeParse(current).success &&
      pollingSchema.safeParse(history).success,
    programCatalog:
      programCatalogSchema.safeParse(programs).success &&
      programs.records.length > 0,
    currentMembership: current.polls.every(
      (poll) =>
        publicationJson(poll) ===
        publicationJson(historical.get(poll.documentId)),
    ),
    eligibleCurrent: current.polls.every(
      ({ averagePolicy }) =>
        averagePolicy === undefined || averagePolicy === "eligible",
    ),
    distinctDeposits: new Set(deposits).size === deposits.length,
    rectifiedFieldwork: correctedDateConflicts.length === 0,
  };
}

export function assertPublicationQuality(documents: Documents) {
  const failures = Object.entries(checkPublicationDocuments(documents))
    .filter(([, passed]) => !passed)
    .map(([check]) => check);
  if (failures.length) {
    throw new Error(
      `Publication data validation failed: ${failures.join(", ")}`,
    );
  }
}
