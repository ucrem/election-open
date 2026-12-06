import type { MetadataRoute } from "next";
import { locales } from "@/lib/messages";
import { alternateUrls, pageUrl, sitePages } from "@/lib/seo";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return sitePages.flatMap((page) =>
    locales.map((locale) => ({
      url: pageUrl(locale, page),
      alternates: { languages: alternateUrls(page) },
    })),
  );
}
