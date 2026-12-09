import {
  publicationDocument,
  publicationIdSchema,
  readStoredPublication,
} from "@/lib/site-publication";
import { runsWithDatabase } from "@/lib/admin-session";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ publicationId: string; asset?: string[] }> },
) {
  const { publicationId, asset } = await context.params;
  const headers = { "Cache-Control": "private, no-store" };
  if (
    !runsWithDatabase() ||
    !publicationIdSchema.safeParse(publicationId).success ||
    (asset && asset.length !== 1)
  ) {
    return new Response(null, { status: 404, headers });
  }
  const publication = await readStoredPublication(publicationId, true);
  if (!publication) return new Response(null, { status: 404, headers });
  const file = asset?.[0];
  switch (file) {
    case undefined:
      return Response.json(publication.manifest, { headers });
    case "national-polls.json":
      return publicationDocument(publication.current, file, publicationId);
    case "national-polls-history.json":
      return publicationDocument(publication.history, file, publicationId);
    case "programs.json":
      return publicationDocument(publication.programs, file, publicationId);
    default:
      return new Response(null, { status: 404, headers });
  }
}
