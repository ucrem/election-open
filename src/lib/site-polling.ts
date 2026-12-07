import "server-only";

import { createClient } from "@supabase/supabase-js";
import { connection } from "next/server";
import { cache } from "react";
import { z } from "zod";
import { localPollingData } from "@/lib/admin-poll-review";
import {
  adminConnection,
  databaseSecret,
  runsWithDatabase,
} from "@/lib/admin-session";
import {
  calculationInputs,
  nationalHistory,
  nationalPolling,
  pollingSchema,
  surveySchema,
} from "@/lib/party-polling";

const databaseSchema = z.strictObject({
  current: pollingSchema,
  history: pollingSchema,
  additions: z.array(surveySchema),
});

export const sitePolling = cache(async () => {
  if (!runsWithDatabase()) {
    const local = await localPollingData();
    const additions =
      local?.additions.map(({ poll, averagePolicy }) => ({
        ...poll,
        averagePolicy,
      })) ?? [];
    return {
      ...calculationInputs(nationalPolling, nationalHistory, additions),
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
  const configuration = adminConnection();
  const secret = databaseSecret();
  if (!configuration || !secret)
    throw new Error("Published polling database is not configured");
  const client = createClient(configuration.url, secret, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      fetch: (input, init) =>
        fetch(input, { ...init, cache: "no-store", redirect: "error" }),
    },
  });
  const { data, error } = await client.rpc("published_polling_data");
  if (error)
    throw new Error("Could not load published polls", { cause: error });
  const { current, history, additions } = databaseSchema.parse(data);
  return { ...calculationInputs(current, history, additions), localIds: [] };
});
