import { adminAccess, adminClient, adminSameOrigin } from "@/lib/admin-auth";
import { after } from "next/server";
import {
  adminPollData,
  fetchPollReview,
  pollDecisionChangeSchema,
  pollReviewEnabled,
  savePollDecision,
  type PollDecisionChange,
} from "@/lib/admin-poll-review";
import {
  dispatchProductionPollJob,
  usesProductionPollJobs,
  wakeExtractionWorker,
} from "@/lib/production-poll-jobs";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

async function respond(change?: "import" | PollDecisionChange) {
  const client = await adminClient(true);
  if (!client || (await adminAccess(client)) !== "allowed") {
    return new Response(null, { status: 403, headers });
  }
  if (!pollReviewEnabled()) return new Response(null, { status: 404, headers });

  try {
    if (change === "import") {
      if (usesProductionPollJobs()) {
        const workspace = await adminPollData();
        await dispatchProductionPollJob("import");
        return Response.json(
          { ...workspace, importQueued: true },
          { status: 202, headers },
        );
      }
      await fetchPollReview();
    } else if (change) {
      const { data, error } = await client.auth.getUser();
      if (error || !data.user)
        return new Response(null, { status: 403, headers });
      if (!(await savePollDecision(change, data.user.id))) {
        return Response.json(await adminPollData(), { status: 409, headers });
      }
      if (change.decision === "approved") after(wakeExtractionWorker);
    }
    return Response.json(await adminPollData(), { headers });
  } catch (error) {
    console.error("Official poll API failed", error);
    return new Response(null, { status: 503, headers });
  }
}

export function GET() {
  return respond();
}

export function POST(request: Request) {
  if (!adminSameOrigin(request))
    return new Response(null, { status: 403, headers });
  return respond("import");
}

export async function PATCH(request: Request) {
  if (!adminSameOrigin(request))
    return new Response(null, { status: 403, headers });
  const change = pollDecisionChangeSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!change.success) return new Response(null, { status: 400, headers });
  return respond(change.data);
}
