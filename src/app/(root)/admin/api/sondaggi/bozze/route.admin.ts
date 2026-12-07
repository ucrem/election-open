import { adminAccess, adminClient, adminSameOrigin } from "@/lib/admin-auth";
import {
  addManualPollDraft,
  adminPollData,
  manualDraftSchema,
  pollReviewEnabled,
} from "@/lib/admin-poll-review";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };
const maxPdfSize = 8 * 1024 * 1024;

export async function POST(request: Request) {
  if (!adminSameOrigin(request))
    return new Response(null, { status: 403, headers });
  const client = await adminClient(true);
  if (!client || (await adminAccess(client)) !== "allowed")
    return new Response(null, { status: 403, headers });
  if (!pollReviewEnabled()) return new Response(null, { status: 404, headers });

  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return new Response(null, { status: 403, headers });
  if (Number(request.headers.get("content-length")) > maxPdfSize + 64 * 1024)
    return new Response(null, { status: 413, headers });

  const form = await request.formData().catch(() => null);
  const fields = [
    "documentId",
    "title",
    "pollster",
    "commissioner",
    "publishedAt",
  ];
  const draft = manualDraftSchema.safeParse(
    Object.fromEntries(fields.map((field) => [field, form?.get(field)])),
  );
  const uploaded = form?.get("pdf");
  if (!draft.success || !(uploaded instanceof File))
    return new Response(null, { status: 400, headers });
  if (uploaded.size > maxPdfSize)
    return new Response(null, { status: 413, headers });
  const pdf = Buffer.from(await uploaded.arrayBuffer());
  if (
    pdf.subarray(0, 5).toString("ascii") !== "%PDF-" ||
    !pdf.subarray(-1024).includes("%%EOF")
  )
    return new Response(null, { status: 415, headers });

  try {
    if (!(await addManualPollDraft(draft.data, pdf, data.user.id)))
      return new Response(null, { status: 409, headers });
    return Response.json(await adminPollData(), { status: 201, headers });
  } catch (failure) {
    console.error("Local draft upload failed", failure);
    return new Response(null, { status: 503, headers });
  }
}
