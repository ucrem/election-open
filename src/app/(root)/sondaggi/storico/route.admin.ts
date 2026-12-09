import { sitePolling } from "@/lib/site-polling";
import { publicationDocument } from "@/lib/site-publication";

export const dynamic = "force-dynamic";

export async function GET() {
  const { history, publicationId } = await sitePolling();
  return publicationDocument(
    history,
    "national-polls-history.json",
    publicationId,
  );
}
