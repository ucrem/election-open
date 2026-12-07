import { readProgramCatalog } from "@/lib/program-catalog-server";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await readProgramCatalog(), {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition":
        'attachment; filename="electionopen-programs-it.json"',
    },
  });
}
