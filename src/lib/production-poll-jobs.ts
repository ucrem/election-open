import "server-only";

import { strFromU8, unzipSync } from "fflate";
import {
  pollAcquisitionReportSchema,
  type PollDiscoveryOutcome,
} from "./poll-acquisition-status";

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
    redirect: init?.redirect ?? "error",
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

const reportFiles = ["direct", "deposits"] as const;
const artifactName = "poll-acquisition-status";
const reportSizeLimit = 256 * 1024;

export async function productionPollDiscoveryOutcome(
  id: string,
): Promise<PollDiscoveryOutcome> {
  const response = await pollJobsRequest(
    `/runs/${id}/artifacts?name=${artifactName}`,
  );
  if (!response.ok)
    throw new Error(`Could not list acquisition reports (${response.status})`);
  const { artifacts } = await response.json();
  const artifact = artifacts.find(
    (item: {
      id: number;
      name: string;
      expired: boolean;
      size_in_bytes: number;
    }) =>
      item.name === artifactName &&
      !item.expired &&
      Number.isSafeInteger(item.id) &&
      item.size_in_bytes > 0 &&
      item.size_in_bytes <= reportSizeLimit,
  );
  if (!artifact) return {};
  const redirect = await pollJobsRequest(`/artifacts/${artifact.id}/zip`, {
    redirect: "manual",
  });
  const location = redirect.headers.get("location");
  if (redirect.status !== 302 || !location)
    throw new Error("Could not locate the acquisition reports");
  const download = new URL(location);
  if (
    download.protocol !== "https:" ||
    !/^productionresultssa[0-9]+\.blob\.core\.windows\.net$/.test(
      download.hostname,
    ) ||
    download.username ||
    download.password ||
    download.port
  )
    throw new Error("Unexpected acquisition report download address");
  const archive = await fetch(download, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8_000),
  });
  if (!archive.ok)
    throw new Error(
      `Could not download acquisition reports (${archive.status})`,
    );
  const bytes = new Uint8Array(await archive.arrayBuffer());
  if (bytes.length > reportSizeLimit)
    throw new Error("Acquisition reports exceed the size limit");
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize }) =>
      originalSize <= reportSizeLimit &&
      reportFiles.some((file) => name === `${file}.json`),
  });
  const outcome: PollDiscoveryOutcome = {};
  for (const file of reportFiles) {
    const content = files[`${file}.json`];
    if (content)
      outcome[file] = pollAcquisitionReportSchema.parse(
        JSON.parse(strFromU8(content)),
      );
  }
  return outcome;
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
