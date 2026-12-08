import { adminAccess, adminClient } from "@/lib/admin-auth";
import {
  adminPollData,
  pollReviewEnabled,
  readReviewPdf,
} from "@/lib/admin-poll-review";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ artifact: string }> },
) {
  const headers = { "Cache-Control": "private, no-store" };
  const client = await adminClient(true);
  if (!client || (await adminAccess(client)) !== "allowed")
    return new Response(null, { status: 403, headers });
  if (!pollReviewEnabled()) return new Response(null, { status: 404, headers });

  const { artifact } = await params;
  const data = await adminPollData({ includeSourceLinks: false });
  const json = {
    "bozza.json": {
      body: data.review && { ...data.review, extractions: data.extractions },
      filename: "sondaggi-bozza.json",
    },
    "attuali.json": { body: data.current, filename: "national-polls.json" },
    "storico.json": {
      body: data.archive,
      filename: "national-polls-history-local.json",
    },
    "scenari.json": {
      body: { reports: data.scenarioArchive },
      filename: "national-poll-scenarios-local.json",
    },
  };
  if (Object.hasOwn(json, artifact)) {
    const { body, filename } = json[artifact as keyof typeof json];
    if (!body) return new Response(null, { status: 404, headers });
    return new Response(`${JSON.stringify(body, null, 2)}\n`, {
      headers: {
        ...headers,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  }

  const match = /^sondaggio-([1-9]\d*)\.pdf$/.exec(artifact);
  const pdf = match && (await readReviewPdf(data.review, Number(match[1])));
  const disposition =
    new URL(request.url).searchParams.get("view") === "1"
      ? "inline"
      : "attachment";
  return pdf
    ? new Response(new Uint8Array(pdf), {
        headers: {
          ...headers,
          "Content-Type": "application/pdf",
          "Content-Disposition": `${disposition}; filename="${artifact}"`,
          "X-Content-Type-Options": "nosniff",
        },
      })
    : new Response(null, { status: 404, headers });
}
