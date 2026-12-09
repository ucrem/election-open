import "server-only";

import { createClient } from "@supabase/supabase-js";
import { connection } from "next/server";
import { cache } from "react";
import { z } from "zod";
import snapshot from "../../public/data/v1/it/programs.json";
import {
  adminConnection,
  databaseSecret,
  runsWithDatabase,
} from "@/lib/admin-session";
import { publicCatalog } from "./program-public-catalog";
import { activePublication } from "./site-publication";
import {
  programCatalogSchema,
  programRevisionSchema,
  programSignalSchema,
} from "@/lib/program-catalog";

export function programDatabase() {
  const config = adminConnection();
  const secret = databaseSecret();
  if (!config || !secret)
    throw new Error("The program catalog database is not configured");
  return createClient(config.url, secret, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      fetch: (input, init) =>
        fetch(input, { ...init, cache: "no-store", redirect: "error" }),
    },
  });
}

export const readProgramCatalog = cache(async () => {
  const useDatabase =
    process.env.VERCEL_ENV !== "preview" &&
    (runsWithDatabase() ||
      (process.env.NODE_ENV === "development" &&
        adminConnection() &&
        databaseSecret()));
  if (!useDatabase) return publicCatalog(programCatalogSchema.parse(snapshot));
  await connection();
  const publication = await activePublication();
  if (publication) return publication.programs;
  const { data, error } = await programDatabase().rpc("program_catalog");
  if (error)
    throw new Error("Could not load the program catalog", { cause: error });
  return publicCatalog(programCatalogSchema.parse(data));
});

const programWorkspaceSchema = z.strictObject({
  revisions: z.array(programRevisionSchema),
  signals: z.array(programSignalSchema),
});

export async function readProgramWorkspace() {
  const { data, error } = await programDatabase().rpc(
    "program_editorial_workspace",
  );
  if (error)
    throw new Error("Could not load the program workspace", { cause: error });
  return programWorkspaceSchema.parse(data);
}
