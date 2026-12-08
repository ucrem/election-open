import "server-only";

import { connection } from "next/server";
import { cache } from "react";
import { z } from "zod";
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
  pollingSchema,
  sourceSurveySchema,
  surveySchema,
} from "@/lib/party-polling";

const databaseSchema = z.strictObject({
  current: pollingSchema,
  history: pollingSchema,
  additions: z.array(surveySchema),
  sources: z.array(sourceSurveySchema),
});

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
  const { data, error } = await pollDatabase().rpc("site_polling_data");
  if (error)
    throw new Error("Could not load published polls", { cause: error });
  const { current, history, additions, sources } = databaseSchema.parse(data);
  return {
    ...calculationInputs(current, history, [...additions, ...sources]),
    localIds: [],
  };
});
