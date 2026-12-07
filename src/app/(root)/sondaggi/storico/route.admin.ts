import { localPollingData } from "@/lib/admin-poll-review";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await localPollingData();
  if (!data) return new Response(null, { status: 404 });

  return Response.json(data.archive, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition":
        'attachment; filename="national-polls-history-local.json"',
    },
  });
}
