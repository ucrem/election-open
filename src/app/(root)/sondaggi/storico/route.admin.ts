import { sitePolling } from "@/lib/site-polling";

export const dynamic = "force-dynamic";

export async function GET() {
  const { history } = await sitePolling();
  return Response.json(history, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition":
        'attachment; filename="national-polls-history.json"',
    },
  });
}
