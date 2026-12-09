import "server-only";

import { connection } from "next/server";
import { cache } from "react";
import {
  localPollingData,
  pollDatabase,
  pollReviewEnabled,
} from "@/lib/admin-poll-review";
import { validatedSourcePolls } from "@/lib/admin-poll-sources";
import { runsWithDatabase } from "@/lib/admin-session";
import {
  calculationInputs,
  nationalHistory,
  nationalPolling,
} from "@/lib/party-polling";

import { activePublication, pollingCandidateSchema } from "./site-publication";

export const sitePolling = cache(async () => {
  if (!runsWithDatabase()) {
    const [local, sources] = await Promise.all([
      localPollingData(),
      pollReviewEnabled() ? validatedSourcePolls() : [],
    ]);
    const additions =
      local?.additions.map(({ poll, averagePolicy }) => ({
        ...poll,
        averagePolicy,
      })) ?? [];
    return {
      ...calculationInputs(nationalPolling, nationalHistory, [
        ...additions,
        ...sources,
      ]),
      publicationId: undefined,
      localIds: additions
        .filter(
          ({ documentId }) =>
            ![...nationalPolling.polls, ...nationalHistory.polls].some(
              (poll) => poll.documentId === documentId,
            ),
        )
        .map(({ documentId }) => documentId),
    };
  }

  await connection();
  const publication = await activePublication();
  if (publication) {
    return {
      analytics: calculationInputs(publication.current, publication.history, [])
        .analytics,
      current: publication.current,
      history: publication.history,
      publicationId: publication.manifest.publicationId,
      localIds: [],
    };
  }
  const { data, error } = await pollDatabase().rpc("site_polling_data");
  if (error)
    throw new Error("Could not load published polls", { cause: error });
  const { current, history, additions, sources } =
    pollingCandidateSchema.parse(data);
  return {
    ...calculationInputs(current, history, [...additions, ...sources]),
    publicationId: undefined,
    localIds: [],
  };
});
