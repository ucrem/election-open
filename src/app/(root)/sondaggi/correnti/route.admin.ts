import { sitePolling } from "@/lib/site-polling";
import { publicationDocument } from "@/lib/site-publication";

export const dynamic = "force-dynamic";

export async function GET() {
  const { current, publicationId } = await sitePolling();
  return publicationDocument(current, "national-polls.json", publicationId);
}
