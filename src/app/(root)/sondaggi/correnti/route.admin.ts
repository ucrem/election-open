import { sitePolling } from "@/lib/site-polling";

export const dynamic = "force-dynamic";

export async function GET() {
  const { current } = await sitePolling();
  return Response.json(current, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": 'attachment; filename="national-polls.json"',
    },
  });
}
