import { expect, test } from "@playwright/test";

const origin = "https://www.electionopen.com";
const locales = ["it", "en"] as const;
const sections = [
  "",
  "polls",
  "parties",
  "programs",
  "methodology",
  "data-quality",
  "electoral-law",
  "changelog",
  "credits",
] as const;
const pathFor = (locale: string, section: string) =>
  `/${locale}/${section ? `${section}/` : ""}`;

const runtime = process.env.ELECTIONOPEN_TEST_RUNTIME === "1";
const indexable = !runtime && process.env.ELECTIONOPEN_INDEXABLE === "1";

test.use({ javaScriptEnabled: false });

for (const locale of locales) {
  for (const section of sections) {
    const path = pathFor(locale, section);
    const canonical = origin + path;
    test(`${path} exposes crawlable HTML and metadata`, async ({ page }) => {
      await page.route("**/*", (route) =>
        route.request().resourceType() === "document"
          ? route.continue()
          : route.abort(),
      );
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      if (runtime)
        expect(response?.headers()["x-robots-tag"]).toContain("noindex");
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator("main h1")).toHaveCount(1);
      await expect(page.locator("main")).toHaveText(/.{100}/s);
      await expect(page).toHaveTitle(/.+ \| ElectionOpen$/);
      await expect(
        page.locator('head meta[name="description"]'),
      ).toHaveAttribute("content", /.+/);
      await expect(page.locator('head meta[name="robots"]')).toHaveAttribute(
        "content",
        indexable ? "index, follow" : "noindex, nofollow",
      );
      await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute(
        "href",
        canonical,
      );
      for (const language of [...locales, "x-default"]) {
        const target = pathFor(
          language === "x-default" ? "it" : language,
          section,
        );
        await expect(
          page.locator(`head link[rel="alternate"][hreflang="${language}"]`),
        ).toHaveAttribute("href", origin + target);
        if (language !== "x-default") {
          await expect(
            page.locator(`a[hreflang="${language}"]`),
          ).toHaveAttribute("href", target);
        }
      }
      for (const [attribute, name, value] of [
        ["property", "og:url", canonical],
        ["property", "og:locale", locale === "it" ? "it_IT" : "en_GB"],
        ["property", "og:image", `${origin}/social-card.png`],
        ["name", "twitter:card", "summary_large_image"],
        ["name", "twitter:image", `${origin}/social-card.png`],
      ]) {
        await expect(
          page.locator(`head meta[${attribute}="${name}"]`),
        ).toHaveAttribute("content", value);
      }

      const schemas = (
        await page
          .locator('script[type="application/ld+json"]')
          .allTextContents()
      ).map((script) => JSON.parse(script));
      if (!section) {
        expect(schemas).toContainEqual(
          expect.objectContaining({
            "@graph": expect.arrayContaining([
              expect.objectContaining({
                "@type": "WebSite",
                url: `${origin}/`,
                publisher: { "@id": `${origin}/#organization` },
              }),
              expect.objectContaining({
                "@type": "Organization",
                "@id": `${origin}/#organization`,
              }),
            ]),
          }),
        );
        for (const destination of sections.filter(
          (section) => section && section !== "data-quality",
        )) {
          expect(
            await page
              .locator(`a[href="${pathFor(locale, destination)}"]`)
              .count(),
          ).toBeGreaterThan(0);
        }
      } else {
        expect(schemas).toContainEqual(
          expect.objectContaining({
            "@type": "BreadcrumbList",
            itemListElement: [
              expect.objectContaining({
                position: 1,
                item: `${origin}/${locale}/`,
              }),
              expect.objectContaining({ position: 2, item: canonical }),
            ],
          }),
        );
      }
      if (section === "polls" || section === "programs") {
        const download = `/data/v1/it/${section === "polls" ? "national-polls-history" : "programs"}.json`;
        expect(schemas).toContainEqual(
          expect.objectContaining({
            "@type": "Dataset",
            url: canonical,
            distribution: expect.objectContaining({
              contentUrl: origin + download,
              encodingFormat: "application/json",
            }),
          }),
        );
        await expect(
          page.locator(`a[href="${download}"][download]`),
        ).toBeAttached();
        await expect(
          page.locator("main header time[datetime]").first(),
        ).toBeVisible();
        if (section === "programs") {
          await expect(
            page.locator(
              'a[href="https://dait.interno.gov.it/elezioni/trasparenza/elezioni-politiche-2022"]',
            ),
          ).toBeAttached();
        }
      }
    });
  }
}

test("publishes the matching sitemap and robots policy", async ({
  request,
}) => {
  const [sitemap, robots, socialCard] = await Promise.all([
    request.get("/sitemap.xml"),
    request.get("/robots.txt"),
    request.get("/social-card.png"),
  ]);
  expect(sitemap.ok()).toBe(true);
  expect(robots.ok()).toBe(true);
  expect(socialCard.headers()["content-type"]).toContain("image/png");
  const xml = await sitemap.text();
  const instructions = await robots.text();
  expect(instructions).toContain("Allow: /");
  const entries = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => url);
  if (indexable) {
    expect(instructions).toContain(`Sitemap: ${origin}/sitemap.xml`);
    expect(entries.sort()).toEqual(
      sections
        .flatMap((section) =>
          locales.map((locale) => origin + pathFor(locale, section)),
        )
        .sort(),
    );
    for (const entry of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      const section = new URL(
        entry[1].match(/<loc>(.*?)<\/loc>/)![1],
      ).pathname.split("/")[2];
      for (const language of [...locales, "x-default"]) {
        expect(entry[1]).toContain(
          `hreflang="${language}" href="${origin + pathFor(language === "en" ? "en" : "it", section)}"`,
        );
      }
    }
  } else {
    expect(instructions).not.toContain("Sitemap:");
    expect(entries).toEqual([]);
  }
});

test("keeps dataset downloads available to clients", async ({ request }) => {
  for (const filename of [
    "national-polls-history.json",
    "programs.json",
    "political-orientation.json",
  ]) {
    const response = await request.get(`/data/v1/it/${filename}`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/json");
    if (runtime)
      expect(response.headers()["x-robots-tag"]).toContain("noindex");
  }
});

test("consolidates legacy root access and keeps missing pages as 404", async ({
  request,
}) => {
  const options = { maxRedirects: 0 };
  const root = await request.get("/", options);
  if (runtime) {
    expect(root.status()).toBe(308);
    expect(root.headers().location).toBe("/it/");
    const legacy = await request.get("/it/polls/?utm_source=seo-check", {
      ...options,
      headers: { Host: "election-open.vercel.app" },
    });
    expect(legacy.status()).toBe(308);
    expect(legacy.headers().location).toBe(
      `${origin}/it/polls/?utm_source=seo-check`,
    );
    const host = { Host: "election-open.vercel.app" };
    for (const [source, destination] of [
      ["/", "/it/"],
      ["/sitemap.xml", "/sitemap.xml"],
    ]) {
      const response = await request.get(source, { ...options, headers: host });
      expect(response.status()).toBe(308);
      expect(response.headers().location).toBe(origin + destination);
    }
    const slash = await request.get("/en/polls", options);
    expect(slash.status()).toBe(308);
    expect(slash.headers().location).toBe("/en/polls/");
  } else {
    expect(root.status()).toBe(200);
    expect(await root.text()).toContain(`rel="canonical" href="${origin}/it/"`);
  }
  for (const missing of ["/fr/", "/fr/polls/", "/it/seo-test-missing/"]) {
    const response = await request.get(missing, options);
    expect(response.status()).toBe(404);
    if (runtime) {
      const html = await response.text();
      expect(html).toContain('name="robots" content="noindex"');
      expect(html).not.toContain('rel="canonical"');
    }
  }
});
