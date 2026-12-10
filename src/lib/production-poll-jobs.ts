import "server-only";

const actions = "https://api.github.com/repos/ucrem/election-open/actions";
const workflow = "production-poll-jobs.yml";

export function usesProductionPollJobs() {
  return process.env.VERCEL_ENV === "production";
}

function pollJobsRequest(path: string, init?: RequestInit) {
  const token = process.env.ELECTIONOPEN_GITHUB_ACTIONS_TOKEN;
  if (!token)
    throw new Error("The production polling worker is not configured");
  return fetch(actions + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2026-03-10",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
    redirect: "error",
  });
}

export async function dispatchProductionPollJob(
  operation: "extract" | "import" | "sources" | "source-history",
  target?: { series: string; surveyDate: string },
) {
  const response = await pollJobsRequest(`/workflows/${workflow}/dispatches`, {
    method: "POST",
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
  });
  if (!response.ok)
    throw new Error(
      `Could not start the production polling worker (${response.status})`,
    );
  const result = await response.json();
  if (
    !Number.isSafeInteger(result.workflow_run_id) ||
    result.workflow_run_id < 1
  )
    throw new Error("GitHub did not return a polling job ID");
  return result.workflow_run_id as number;
}

export async function productionPollJobStatus(id: string) {
  const response = await pollJobsRequest(`/runs/${id}`);
  if (response.status === 404) return null;
  if (!response.ok)
    throw new Error(`Could not read the polling job (${response.status})`);
  const run = await response.json();
  if (run.path?.split("@")[0] !== `.github/workflows/${workflow}`) return null;
  if (run.status !== "completed") return "running";
  return run.conclusion === "success" ? "success" : "failed";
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
