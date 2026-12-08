import type { MetadataRoute } from "next";
import { allowIndexing, siteOrigin } from "@/lib/indexing";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: allowIndexing
      ? new URL("/sitemap.xml", siteOrigin).href
      : undefined,
  };
}
