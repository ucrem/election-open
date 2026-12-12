import { adminAccess, adminClient, adminSameOrigin } from "@/lib/admin-auth";
import { z } from "zod";
import {
  fetchPollSources,
  pollReviewEnabled,
  searchOfficialSourceDeposit,
} from "@/lib/admin-poll-review";
import {
  adminPollSources,
  revokeSourcePoll,
  sourceRevocationSchema,
  sourceValidationSchema,
  sourceWaveSchema,
  validateSourcePoll,
} from "@/lib/admin-poll-sources";
import {
  dispatchProductionPollJob,
  productionPollDiscoveryOutcome,
  productionPollJobStatus,
  usesProductionPollJobs,
} from "@/lib/production-poll-jobs";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
const sourceReviewSchema = z.union([
  sourceValidationSchema,
  sourceRevocationSchema,
]);

async function respond(
  check: boolean,
  run?: string | null,
  withOutcome = false,
) {
  const client = await adminClient(true);
  if (!client || (await adminAccess(client)) !== "allowed")
    return new Response(null, { status: 403, headers });
  if (!pollReviewEnabled()) return new Response(null, { status: 404, headers });

  try {
    if (run != null) {
      if (!/^[1-9]\d{0,15}$/.test(run) || !usesProductionPollJobs())
        return new Response(null, { status: 400, headers });
      const state = await productionPollJobStatus(run);
      if (!state) return new Response(null, { status: 404, headers });
      const outcome =
        withOutcome && state !== "running"
          ? await productionPollDiscoveryOutcome(run).catch(
              (error: unknown) => {
                console.error(
                  "Could not read the poll acquisition report",
                  error,
                );
                return {};
              },
            )
          : undefined;
      return Response.json({ state, outcome }, { headers });
    }
    if (check && usesProductionPollJobs()) {
      const runId = await dispatchProductionPollJob("sources");
      return Response.json({ runId }, { status: 202, headers });
    }
    const outcome = check ? await fetchPollSources() : undefined;
    return Response.json(
      { ...(await adminPollSources()), outcome },
      { headers },
    );
  } catch (error) {
    console.error("Poll source check failed", error);
    return new Response(null, { status: 503, headers });
  }
}

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  return respond(false, params.get("run"), params.get("outcome") === "1");
}

export function POST(request: Request) {
  if (!adminSameOrigin(request))
    return new Response(null, { status: 403, headers });
  return respond(true);
}

export async function PATCH(request: Request) {
  if (!adminSameOrigin(request))
    return new Response(null, { status: 403, headers });
  const client = await adminClient(true);
  if (!client || (await adminAccess(client)) !== "allowed")
    return new Response(null, { status: 403, headers });
  if (!pollReviewEnabled()) return new Response(null, { status: 404, headers });
  const input = sourceReviewSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!input.success) return new Response(null, { status: 400, headers });
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return new Response(null, { status: 403, headers });
  try {
    const updated =
      "reason" in input.data
        ? await revokeSourcePoll(input.data, user.id)
        : await validateSourcePoll(input.data, user.id);
    if (!updated) return new Response(null, { status: 409, headers });
    return Response.json(await adminPollSources(), { headers });
  } catch (error) {
    console.error("Poll source review failed", error);
    return new Response(null, { status: 503, headers });
  }
}

export async function PUT(request: Request) {
  if (!adminSameOrigin(request))
    return new Response(null, { status: 403, headers });
  const client = await adminClient(true);
  if (!client || (await adminAccess(client)) !== "allowed")
    return new Response(null, { status: 403, headers });
  if (!pollReviewEnabled()) return new Response(null, { status: 404, headers });
  const input = sourceWaveSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!input.success) return new Response(null, { status: 400, headers });
  try {
    const current = await adminPollSources();
    const { series, surveyDate } = input.data;
    if (
      !current.waves.some(
        (wave) => wave.series === series && wave.surveyDate === surveyDate,
      )
    )
      return Response.json(current, { status: 409, headers });
    if (usesProductionPollJobs()) {
      const runId = await dispatchProductionPollJob(
        "source-history",
        input.data,
      );
      return Response.json({ runId }, { status: 202, headers });
    }
    await searchOfficialSourceDeposit(series, surveyDate);
    return Response.json(await adminPollSources(), { headers });
  } catch (error) {
    console.error("Official source deposit lookup failed", error);
    return new Response(null, { status: 503, headers });
  }
}
