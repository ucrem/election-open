import { readProgramCatalog } from "@/lib/program-catalog-server";
import { activePublication, describePublication } from "@/lib/site-publication";
import { sitePolling } from "@/lib/site-polling";

export const dynamic = "force-dynamic";

export async function GET() {
  const active = await activePublication();
  const headers = { "Cache-Control": "private, no-store" };
  if (active) return Response.json(active.manifest, { headers });
  const [{ current, history }, programs] = await Promise.all([
    sitePolling(),
    readProgramCatalog(),
  ]);
  const mode = process.env.VERCEL_ENV === "preview" ? "preview" : "legacy";
  return Response.json(
    describePublication({ current, history, programs }, mode),
    { headers },
  );
}
