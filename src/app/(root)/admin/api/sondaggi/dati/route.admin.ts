import { adminAccess, adminClient, adminSameOrigin } from "@/lib/admin-auth";
import { after } from "next/server";
import {
  adminPollData,
  archivePoll,
  pollArchiveRequestSchema,
  pollDocumentSchema,
  pollPreparationSchema,
  pollReviewEnabled,
  preparePoll,
  publishPreparedDeposit,
  queuePollExtraction,
} from "@/lib/admin-poll-review";
import { wakeExtractionWorker } from "@/lib/production-poll-jobs";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

async function update(
  request: Request,
  action: "prepare" | "archive" | "extract",
) {
  if (!adminSameOrigin(request))
    return new Response(null, { status: 403, headers });
  const client = await adminClient(true);
  if (!client || (await adminAccess(client)) !== "allowed")
    return new Response(null, { status: 403, headers });
  if (!pollReviewEnabled()) return new Response(null, { status: 404, headers });

  const body: unknown = await request.json().catch(() => null);
  try {
    if (action === "prepare") {
      const input = pollPreparationSchema.safeParse(body);
      if (!input.success)
        return Response.json({ status: "invalid" }, { status: 400, headers });
      const status = await preparePoll(input.data);
      if (status === "invalid" || status === "missing-parties")
        return Response.json({ status }, { status: 400, headers });
      return Response.json(
        { status, workspace: await adminPollData() },
        { status: status === "prepared" ? 200 : 409, headers },
      );
    }

    if (action === "extract") {
      const input = pollDocumentSchema.safeParse(body);
      if (!input.success)
        return Response.json({ status: "invalid" }, { status: 400, headers });
      const status = await queuePollExtraction(input.data);
      if (status === "queued") after(wakeExtractionWorker);
      return Response.json(
        { status, workspace: await adminPollData() },
        {
          status: { queued: 202, unchanged: 200, "not-ready": 409 }[status],
          headers,
        },
      );
    }

    const input = pollArchiveRequestSchema.safeParse(body);
    if (!input.success)
      return Response.json({ status: "invalid" }, { status: 400, headers });
    const result = input.data.publish
      ? await publishPreparedDeposit(input.data)
      : await archivePoll(input.data);
    const success =
      result.status === "published" ||
      result.status === "archived" ||
      result.status === "already-archived";
    return Response.json(
      { ...result, workspace: await adminPollData() },
      { status: success ? 200 : 409, headers },
    );
  } catch (error) {
    console.error("Could not update the local survey archive", error);
    return new Response(null, { status: 503, headers });
  }
}

export function PUT(request: Request) {
  return update(request, "prepare");
}

export function POST(request: Request) {
  return update(request, "archive");
}

export function PATCH(request: Request) {
  return update(request, "extract");
}
