import "server-only";

export function usesProductionPollJobs() {
  return process.env.VERCEL_ENV === "production";
}

export async function dispatchProductionPollJob(
  operation: "extract" | "import" | "sources" | "source-history",
  target?: { series: string; surveyDate: string },
) {
  const token = process.env.ELECTIONOPEN_GITHUB_ACTIONS_TOKEN;
  if (!token)
    throw new Error("The production polling worker is not configured");
  const response = await fetch(
    "https://api.github.com/repos/ucrem/election-open/actions/workflows/production-poll-jobs.yml/dispatches",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ref: "main",
        inputs: {
          operation,
          ...(target && {
            source_series: target.series,
            source_date: target.surveyDate,
          }),
        },
      }),
      signal: AbortSignal.timeout(8_000),
      redirect: "error",
    },
  );
  if (!response.ok)
    throw new Error(
      `Could not start the production polling worker (${response.status})`,
    );
}

export async function wakeExtractionWorker() {
  if (!usesProductionPollJobs()) return;
  try {
    await dispatchProductionPollJob("extract");
  } catch (error) {
    // Supabase keeps the queued job for the scheduled worker.
    console.error("Could not wake the scheduled PDF worker", error);
  }
}
