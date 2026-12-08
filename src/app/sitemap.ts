import type { MetadataRoute } from "next";
import { allowIndexing } from "@/lib/indexing";
import { locales } from "@/lib/messages";
import { alternateUrls, pageUrl, sitePages } from "@/lib/seo";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!allowIndexing) return [];
  return sitePages.flatMap((page) =>
    locales.map((locale) => ({
      url: pageUrl(locale, page),
      alternates: { languages: alternateUrls(page) },
    })),
  );
}
