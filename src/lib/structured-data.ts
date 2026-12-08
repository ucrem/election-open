import { siteOrigin } from "@/lib/indexing";
import { locales, type Locale } from "@/lib/messages";
import { breadcrumbName, pageUrl, type SitePage } from "@/lib/seo";

const context = "https://schema.org";
const home = new URL("/", siteOrigin).href;
const organization = {
  "@type": "Organization",
  "@id": `${home}#organization`,
  name: "ElectionOpen",
  url: home,
};

export const websiteSchema = {
  "@context": context,
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${home}#website`,
      name: "ElectionOpen",
      url: home,
      inLanguage: locales,
      publisher: { "@id": organization["@id"] },
    },
    organization,
  ],
};

export function breadcrumbSchema(locale: Locale, page: Exclude<SitePage, "">) {
  return {
    "@context": context,
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "ElectionOpen",
        item: pageUrl(locale, ""),
      },
      {
        "@type": "ListItem",
        position: 2,
        name: breadcrumbName(locale, page),
        item: pageUrl(locale, page),
      },
    ],
  };
}

export function datasetSchema({
  locale,
  page,
  name,
  description,
  download,
  source,
}: {
  locale: Locale;
  page: "polls" | "programs";
  name: string;
  description: string;
  download: string;
  source?: string;
}) {
  return {
    "@context": context,
    "@type": "Dataset",
    "@id": `${pageUrl("it", page)}#dataset`,
    name,
    description,
    url: pageUrl(locale, page),
    publisher: organization,
    spatialCoverage: { "@type": "Country", name: "Italia" },
    isBasedOn: source,
    distribution: {
      "@type": "DataDownload",
      contentUrl: new URL(download, siteOrigin).href,
      encodingFormat: "application/json",
    },
  };
}
