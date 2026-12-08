import "server-only";

import { createClient } from "@supabase/supabase-js";
import {
  adminConnection,
  databaseSecret,
  localAdminEnvironment,
  runsWithDatabase,
} from "./admin-session";

export function pollReviewEnabled() {
  const connection = adminConnection();
  return (
    connection !== null &&
    (localAdminEnvironment(connection.url) || runsWithDatabase()) &&
    Boolean(databaseSecret())
  );
}

export function pollDatabase() {
  const connection = adminConnection();
  const key = databaseSecret();
  if (!key || !connection || !pollReviewEnabled()) {
    throw new Error("Survey database is not configured");
  }
  return createClient(connection.url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      fetch: (input, init) =>
        fetch(input, { ...init, redirect: "error", cache: "no-store" }),
    },
  });
}
