import { readProgramCatalog } from "@/lib/program-catalog-server";
import { activePublication, publicationDocument } from "@/lib/site-publication";

export const dynamic = "force-dynamic";

export async function GET() {
  const publication = await activePublication();
  return publicationDocument(
    await readProgramCatalog(),
    "electionopen-programs-it.json",
    publication?.manifest.publicationId,
  );
}
