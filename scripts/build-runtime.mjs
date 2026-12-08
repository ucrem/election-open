import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

if (process.env.VERCEL_ENV === "production") {
  const {
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    ELECTIONOPEN_GITHUB_ACTIONS_TOKEN,
  } = process.env;
  const key =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (
    !SUPABASE_URL ||
    !SUPABASE_PUBLISHABLE_KEY ||
    !key ||
    !ELECTIONOPEN_GITHUB_ACTIONS_TOKEN
  )
    throw new Error(
      "Configure production Supabase and the polling workflow token before deploying ElectionOpen.",
    );
  const target = new URL(SUPABASE_URL);
  if (
    target.protocol !== "https:" ||
    !/^[a-z0-9]+\.supabase\.co$/.test(target.hostname)
  )
    throw new Error(
      "Vercel Production requires the hosted Supabase project URL.",
    );
  const loadData = (rpc) =>
    fetch(new URL(`/rest/v1/rpc/${rpc}`, target), {
      method: "POST",
      headers: {
        apikey: key,
        ...(!key.startsWith("sb_secret_") && {
          Authorization: `Bearer ${key}`,
        }),
        "Content-Type": "application/json",
      },
      body: "{}",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
  const [pollResponse, programResponse] = await Promise.all([
    loadData("published_polling_data"),
    loadData("program_catalog"),
  ]);
  if (!pollResponse.ok || !programResponse.ok)
    throw new Error(
      "Apply the production Supabase migrations before deploying ElectionOpen.",
    );
  const [published, programs] = await Promise.all([
    pollResponse.json(),
    programResponse.json(),
  ]);
  if (!published?.current?.polls?.length || !published?.history?.polls?.length)
    throw new Error(
      "Seed the production polling archive before deploying ElectionOpen.",
    );
  if (!programs?.records?.length)
    throw new Error(
      "Seed the production program catalog before deploying ElectionOpen.",
    );
}

const next = fileURLToPath(import.meta.resolve("next/dist/bin/next"));
const result = spawnSync(process.execPath, [next, "build"], {
  env: { ...process.env, ELECTIONOPEN_RUNTIME: "1" },
  stdio: "inherit",
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
