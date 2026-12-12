import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import municipalVotes from "../../public/data/v1/it/municipal-votes-2022.json";
import { coalitionTotals } from "../../src/lib/coalition-average";
import { dashboardProjection } from "../../src/lib/dashboard-projection";
import {
  fittedMunicipalVotes,
  projectedResult,
} from "../../src/lib/projection-fit";
import { formatDate } from "../../src/lib/date-format";
import { governabilityWinner } from "../../src/lib/governability";
import { messages } from "../../src/lib/messages";
import {
  municipalProjection,
  projectionLabel,
} from "../../src/lib/municipal-projection";
import {
  annualPartyPolling,
  currentPollCutoff,
  nationalPollArchive,
  nationalPolling,
  partyPolling,
  pollDateRange,
  pollInsights,
  pollingWindowStart,
  latestPollsAt,
  latestPublishedPoll,
} from "../../src/lib/party-polling";
import { pollingOptions } from "../../src/lib/polling-options";
import { allocateSeats } from "../../src/lib/seats";

const { start: annualStart, end: annualEnd } = annualPartyPolling.range;
const englishDate = (date: string) =>
  formatDate("en-GB", date, { dateStyle: "medium" });
const percent = (share: number, locale = "en-GB", digits = 1) =>
  new Intl.NumberFormat(locale, {
    style: "percent",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(share / 100);
const nameOf = (id: string) =>
  pollingOptions.find((option) => option.id === id)?.name;
const ranked = [...partyPolling].sort(
  ([, a], [, b]) => b.current.share - a.current.share,
);
const averagePolls = latestPollsAt(nationalPolling.polls, currentPollCutoff);
const latestPoll = latestPublishedPoll(nationalPolling.polls);
const overviewProjection = dashboardProjection(averagePolls, currentPollCutoff);

test("the polling average includes SWG and the archive preserves its wording", async ({
  page,
}) => {
  await page.goto("/it/polls/");
  await expect(
    page.getByRole("region", { name: messages.it.politicalOrientation.title }),
  ).toBeVisible();
  const average = page.getByRole("region", {
    name: "Senza una scelta di voto",
  });
  await expect(average).toContainText(
    "3 rilevazioni · Only Numbers · SWG · YouTrend",
  );
  await expect(average).toContainText("34,3%");

  const archive = page.getByRole("region", {
    name: "Archivio delle rilevazioni",
  });
  const swg = archive.locator("details").filter({
    has: page.locator('summary time[datetime="2026-11-30"]'),
    hasText: "SWG",
  });
  await swg.locator("summary").click();
  await expect(
    swg.locator("dt", { hasText: "Non si esprime (dato della fonte)" }),
  ).toBeVisible();
  await expect(
    swg.locator("dt", { hasText: "Indecisi e astenuti" }),
  ).toHaveCount(0);
});

test("the public manifest identifies the datasets served by the export", async ({
  request,
}) => {
  const root = "/data/v1/it/";
  const manifest = await request.get(`${root}publication.json`);
  expect(manifest.ok()).toBe(true);
  const release = await manifest.json();
  expect(release.latestPollPublishedAt).toBe(currentPollCutoff);
  expect(release.projectionAsOf).toBe(municipalProjection.asOf);
  const national = await request.get(`${root}national-polls.json`);
  expect(national.ok()).toBe(true);
  expect(
    createHash("sha256")
      .update(await national.body())
      .digest("hex"),
  ).toBe(release.sha256["national-polls.json"]);
});

test("the public changelog links to GitHub releases in both languages", async ({
  page,
}) => {
  await page.goto("/it/");
  const nav = page.getByRole("navigation", { name: "Navigazione principale" });
  const changelog = nav.getByRole("link", { name: "Changelog" });
  await expect(changelog).toBeInViewport();
  await expect(changelog).not.toHaveAttribute("target", "_blank");
  await changelog.click();
  await expect(page).toHaveURL(/\/it\/changelog\/$/);
  const latest = page.locator('[id="v0.2.0"]');
  const first = page.locator('[id="v0.1.0"]');
  const programs = page.locator('[id="v0.3.0"]');
  const programsRelease =
    "https://github.com/ucrem/election-open/releases/tag/v0.3.0";
  const latestRelease =
    "https://github.com/ucrem/election-open/releases/tag/v0.2.0";
  await expect(
    page.getByRole("heading", { name: "Prima versione pubblica" }),
  ).toBeVisible();
  const release = "https://github.com/ucrem/election-open/releases/tag/v0.1.0";
  const releaseLink = first.getByRole("link", { name: "Release su GitHub" });
  await expect(
    programs.getByRole("link", { name: "Release su GitHub" }),
  ).toHaveAttribute("href", programsRelease);
  await expect(
    latest.getByRole("link", { name: "Release su GitHub" }),
  ).toHaveAttribute("href", latestRelease);
  await expect(releaseLink).toHaveAttribute("href", release);
  await expect(releaseLink).toHaveAttribute("rel", "noopener noreferrer");
  await page
    .context()
    .route(release, (route) => route.fulfill({ status: 200 }));
  const popupPromise = page.waitForEvent("popup");
  await releaseLink.click();
  const popup = await popupPromise;
  await expect(popup).toHaveURL(release);
  await expect(page).toHaveURL(/\/it\/changelog\/$/);
  await popup.close();
  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en\/changelog\/$/);
  await expect(
    programs.getByRole("link", { name: "GitHub release" }),
  ).toHaveAttribute("href", programsRelease);
  await expect(
    page.getByRole("heading", { name: "First public release" }),
  ).toBeVisible();
  await expect(
    first.getByRole("link", { name: "GitHub release" }),
  ).toHaveAttribute("href", release);
  await expect(
    first.getByRole("link", { name: "GitHub release" }),
  ).toHaveAttribute("target", "_blank");
  await expect(
    latest.getByRole("link", { name: "GitHub release" }),
  ).toHaveAttribute("href", latestRelease);
});

test("the public credits link to sources, licenses and the plain-text download", async ({
  page,
}) => {
  await page.goto("/it/");
  await page.getByRole("link", { name: "Crediti", exact: true }).click();
  await expect(page).toHaveURL(/\/it\/credits\/$/);
  await expect(
    page.getByRole("heading", { name: "Crediti", exact: true }),
  ).toBeVisible();
  const pd = page.locator("#it-ir-29");
  await expect(pd.getByRole("link", { name: "Fonte" })).toHaveAttribute(
    "href",
    /^https:\/\/commons\.wikimedia\.org\//,
  );
  await expect(pd.getByRole("link", { name: "CC BY-SA 4.0" })).toHaveAttribute(
    "href",
    "https://creativecommons.org/licenses/by-sa/4.0/",
  );
  await expect(
    page.locator("#avs").getByRole("link", { name: "Fonte" }),
  ).toHaveAttribute("href", "https://verdisinistra.it/materiali/");
  const txt = page.getByRole("link", {
    name: "Scarica i crediti in formato TXT",
  });
  await expect(txt).toHaveAttribute("download", "");
  await expect(txt).not.toHaveAttribute("target", "_blank");
  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en\/credits\/$/);
  await expect(
    page.getByRole("heading", { name: "Credits", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Political alignment" }),
  ).toBeVisible();
});

test("the static site serves reciprocal SEO metadata, a sitemap and the social card", async ({
  page,
  request,
}) => {
  await page.goto("/it/changelog/");
  const canonical = await page
    .locator('link[rel="canonical"]')
    .getAttribute("href");
  const origin = new URL(canonical!).origin;
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    /ElectionOpen/,
  );
  await expect(page.locator('link[hreflang="en"]')).toHaveAttribute(
    "href",
    `${origin}/en/changelog/`,
  );
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    "content",
    `${origin}/it/changelog/`,
  );
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
    "content",
    "summary_large_image",
  );
  await page.getByRole("link", { name: "English" }).click();
  await expect(page.locator('link[hreflang="it"]')).toHaveAttribute(
    "href",
    `${origin}/it/changelog/`,
  );
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute(
    "content",
    "en_GB",
  );

  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBe(true);
  const locations = (await sitemap.text()).match(/<loc>[^<]+<\/loc>/g);
  expect(locations).toHaveLength(18);
  expect(locations).toContain(`<loc>${origin}/it/data-quality/</loc>`);
  expect(locations).toContain(`<loc>${origin}/en/data-quality/</loc>`);
  expect(locations).toContain(`<loc>${origin}/it/programs/</loc>`);
  expect(locations).toContain(`<loc>${origin}/en/programs/</loc>`);
  expect(locations).toContain(`<loc>${origin}/it/credits/</loc>`);
  expect(locations).toContain(`<loc>${origin}/en/credits/</loc>`);
  const robots = await request.get("/robots.txt");
  expect(robots.ok()).toBe(true);
  expect(await robots.text()).toMatch(/Allow: \//);
  const image = await request.get("/social-card.png");
  expect(image.ok()).toBe(true);
  expect(image.headers()["content-type"]).toMatch(/^image\/png/);
  const png = await image.body();
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
});

test("the light theme follows the user across pages, reloads and languages", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/it/");
  const root = page.locator("html");
  await expect(root).toHaveCSS("color-scheme", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(root).toHaveCSS("color-scheme", "dark");
  await page.getByRole("button", { name: "Attiva tema chiaro" }).click();
  await expect(root).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".map-panel")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );

  await page
    .getByRole("navigation", { name: "Navigazione principale" })
    .getByRole("link", { name: "Sondaggi", exact: true })
    .click();
  await expect(page).toHaveURL(/\/it\/polls\/$/);
  await expect(root).toHaveAttribute("data-theme", "light");
  await expect(
    page.locator(".poll-comparison-plot canvas").first(),
  ).toBeVisible();

  await page.reload();
  await expect(root).toHaveCSS("color-scheme", "light");
  await page.getByRole("link", { name: "English", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/polls\/$/);
  if (partyPolling.has("avs")) {
    const avs = page.locator(".poll-average-list").getByRole("link", {
      name: "Alleanza Verdi e Sinistra",
      exact: true,
    });
    await expect(avs).toHaveAttribute(
      "href",
      "/en/methodology/#ballot-option-avs",
    );
    await expect(avs.locator("img")).toHaveAttribute(
      "src",
      "/party-logos/avs.webp",
    );
  }
  await expect(root).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await expect(root).toHaveCSS("color-scheme", "dark");
  await expect(
    page.locator(".poll-comparison-plot canvas").first(),
  ).toBeVisible();
  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await expect(root).not.toHaveAttribute("data-theme", "light");
});

test("the methodology documents the published polling average and anchors the dashboard cards", async ({
  page,
}) => {
  await page.goto("/it/polls/");
  const nav = page.getByRole("navigation", { name: "Navigazione principale" });
  await expect(nav.getByRole("link", { name: "Metodologia" })).toHaveAttribute(
    "href",
    "/it/methodology/",
  );

  const average = page.getByRole("region", {
    name: "Media dei sondaggi",
    exact: true,
  });
  await expect(
    page
      .getByRole("region", { name: messages.it.pollComparisonTitle })
      .getByRole("link", { name: "Metodologia" }),
  ).toHaveAttribute("href", "/it/methodology/#polling-trends");
  await expect(
    page
      .getByRole("region", { name: "Archivio delle rilevazioni" })
      .getByRole("link", { name: "Metodologia" }),
  ).toHaveAttribute("href", "/it/methodology/#sources");
  await average.getByRole("link", { name: "Metodologia" }).click();
  await expect(page).toHaveURL(/\/it\/methodology\/#polling-average$/);
  await expect(
    page.getByRole("heading", { name: "Metodologia", exact: true }),
  ).toBeVisible();
  const example = page.locator(".methodology-example");
  const [exampleId, { current }] =
    ranked.find(([, { current }]) => current.documents.length > 1) ?? ranked[0];
  const surveys = nationalPolling.polls.filter(({ documentId }) =>
    current.documents.includes(documentId),
  );
  const number = new Intl.NumberFormat("it-IT", {
    useGrouping: "always",
    maximumFractionDigits: 2,
  });
  const weighted = surveys.reduce(
    (sum, survey) =>
      sum +
      survey.sampleSize *
        survey.results.find(({ partyId }) => partyId === exampleId)!.share,
    0,
  );
  await expect(example.getByRole("table").getByRole("row")).toHaveCount(
    surveys.length + 1,
  );
  for (const id of current.documents) {
    await expect(
      example.getByRole("cell", { name: String(id), exact: true }),
    ).toBeVisible();
  }
  await expect(
    example.getByText(number.format(weighted), { exact: true }),
  ).toBeVisible();
  await expect(example.locator(".methodology-equation")).toContainText(
    number.format(surveys.reduce((sum, survey) => sum + survey.sampleSize, 0)),
  );
  await expect(
    example.getByText(percent(current.share, "it-IT"), { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator("#sources")
      .getByRole("link", { name: /Archivio ufficiale dei sondaggi/ }),
  ).toHaveAttribute("href", "https://www.sondaggipoliticoelettorali.it/");
  await expect(
    page
      .locator("#downloads")
      .getByRole("link", { name: /Storico dei sondaggi nazionali/ }),
  ).toHaveAttribute("href", "/data/v1/it/national-polls-history.json");

  await page.getByRole("link", { name: "English", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/methodology\/$/);
  await expect(
    page.getByRole("heading", { name: "Methodology", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Worked example/ }),
  ).toBeVisible();
  await expect(
    page
      .locator(".methodology-example")
      .getByText(percent(current.share), { exact: true }),
  ).toBeVisible();

  await page.goto("/en/");
  const map = page.getByRole("region", { name: "Voting intention by area" });
  const mapMethod = map.getByRole("link", { name: "Methodology" });
  await expect(mapMethod).toHaveAttribute(
    "href",
    "/en/methodology/#map-projection",
  );
  await map.getByRole("button", { name: "Local polls" }).click();
  await expect(mapMethod).toHaveAttribute("href", "/en/methodology/#map-polls");
  await map.getByRole("button", { name: "Chamber 2022" }).click();
  await expect(mapMethod).toHaveAttribute(
    "href",
    "/en/methodology/#map-results",
  );
  await expect(
    page
      .getByRole("region", { name: "Seat simulator" })
      .getByRole("link", { name: "Methodology" }),
  ).toHaveAttribute("href", "/en/methodology/#seat-simulator");
  await expect(
    page
      .getByRole("region", { name: "Electoral law 180/2026" })
      .getByRole("link", { name: "Methodology" }),
  ).toHaveAttribute("href", "/en/methodology/#coalition-scenario");
});

test("the exported pages support localization, map layers, chart ranges and JSON downloads", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
  await expect(
    page.getByRole("heading", { name: "Elezioni in Italia" }),
  ).toBeVisible();
  const earliest = annualPartyPolling.timeline[0].date;
  const recent = annualPartyPolling.timeline.find(
    ({ date }) => date >= pollDateRange(annualEnd, 3).start,
  )!.date;
  const [leadingId, leading] = ranked[0];
  const leadingName = nameOf(leadingId)!;
  const overviewCards = page.getByRole("region", {
    name: messages.it.topParties,
  });
  await expect(
    overviewCards.getByRole("heading", { name: "Alleanza Verdi e Sinistra" }),
  ).toBeVisible();
  await expect(
    overviewCards.getByRole("listitem").filter({
      has: page.getByRole("heading", { name: /Movimento 5 Stelle/i }),
    }),
  ).toContainText(messages.it.partyAlignment.left);
  await expect(
    page.getByRole("region", {
      name: messages.it.politicalOrientation.title,
    }),
  ).toHaveCount(0);
  for (const date of [annualStart, annualEnd]) {
    await expect(overviewCards.locator(`time[datetime="${date}"]`)).toHaveCount(
      8,
    );
  }
  await expect(overviewCards.locator(".sparkline-last-point")).toHaveCount(8);
  const overviewTrace = await overviewCards
    .locator(".sparkline polyline")
    .first()
    .getAttribute("points");
  await page.getByRole("link", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Polls", exact: true })
    .click();
  await expect(page).toHaveURL(/\/en\/polls\/$/);
  await expect(
    page.getByRole("heading", { name: "National polls" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: messages.en.politicalOrientation.title }),
  ).toBeVisible();
  const comparison = page.getByRole("region", {
    name: messages.en.pollComparisonTitle,
  });
  await expect(comparison).toContainText("Last 12 months");
  await expect(
    comparison.getByRole("list", {
      name: messages.en.pollComparisonMetrics,
    }),
  ).toContainText(percent(partyPolling.get("it-ir-04")!.current.share));
  const partyPicker = comparison.locator(".poll-party-picker > summary");
  await partyPicker.click();
  const fdiSelection = comparison.getByRole("checkbox", {
    name: "Fratelli d'Italia",
  });
  const pdSelection = comparison.getByRole("checkbox", {
    name: "Partito Democratico",
  });
  const m5sSelection = comparison.getByRole("checkbox", {
    name: /Movimento 5 Stelle/i,
  });
  const azioneSelection = comparison.getByRole("checkbox", { name: "AZIONE" });
  await expect(fdiSelection).toBeChecked();
  await expect(pdSelection).toBeChecked();
  await expect(m5sSelection).toBeChecked();
  await expect(comparison.locator("canvas").first()).toBeVisible();
  await comparison.getByText("View chart data", { exact: true }).click();
  const comparisonTable = comparison.getByRole("table");
  await expect(comparisonTable.getByRole("columnheader")).toHaveCount(4);
  await expect(
    comparisonTable.locator(`time[datetime="${earliest}"]`),
  ).toBeAttached();
  await expect(
    comparisonTable.locator(`time[datetime="${annualEnd}"]`),
  ).toBeAttached();
  await azioneSelection.check();
  const dateSwitch = comparison.getByRole("group", {
    name: "Chart time range",
  });
  await dateSwitch
    .getByRole("button", { name: "3 months", exact: true })
    .click();
  await expect(comparison).toContainText("Last 3 months");
  await expect(
    dateSwitch.getByRole("button", { name: "3 months", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  if (earliest < recent) {
    await expect(
      comparisonTable.locator(`time[datetime="${earliest}"]`),
    ).toHaveCount(0);
  }
  await expect(
    comparisonTable.locator(`time[datetime="${recent}"]`),
  ).toBeAttached();
  await expect(azioneSelection).toBeChecked();
  await dateSwitch
    .getByRole("button", { name: "12 months", exact: true })
    .click();
  await expect(
    comparisonTable.getByRole("columnheader", { name: "AZIONE" }),
  ).toBeVisible();
  await pdSelection.uncheck();
  await expect(
    comparisonTable.getByRole("columnheader", { name: "Partito Democratico" }),
  ).toHaveCount(0);
  await fdiSelection.uncheck();
  await m5sSelection.uncheck();
  await azioneSelection.uncheck();
  await expect(comparison.getByRole("status")).toHaveText(
    "Select a party to display its polling trend.",
  );
  await comparison.getByRole("button", { name: "Reset selection" }).click();
  await expect(pdSelection).toBeChecked();
  await pdSelection.press("Escape");
  await expect(partyPicker).toBeFocused();
  await expect(pdSelection).toBeHidden();
  const firms = page.getByRole("region", { name: "Compare polling firms" });
  const comparable = pollInsights.latestByPollster.find(
    (survey) =>
      survey.results.some((row) => row.partyId === "it-ir-63") &&
      survey.results.some((row) => row.partyId === leadingId),
  )!;
  const firm = firms
    .getByRole("listitem")
    .filter({ hasText: comparable.pollster });
  await expect(firm).toContainText(
    percent(comparable.results.find((row) => row.partyId === leadingId)!.share),
  );
  await firms.getByRole("combobox").selectOption("it-ir-63");
  await expect(firm).toContainText(
    percent(
      comparable.results.find((row) => row.partyId === "it-ir-63")!.share,
    ),
  );
  await expect(
    page.getByRole("region", { name: "Surveys by month" }),
  ).toContainText(
    `${pollInsights.monthlyPublications.reduce((sum, { count }) => sum + count, 0)} surveys in the chart`,
  );
  const averages = page.getByRole("region", { name: "Polling average" });
  await expect(
    averages.getByText("Poll fieldwork ended", { exact: true }),
  ).toBeVisible();
  await expect(averages.locator(".poll-average-window strong")).toHaveText(
    new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).formatRange(
      new Date(pollingWindowStart(annualEnd)),
      new Date(annualEnd),
    ),
  );
  const averageRows = averages.getByRole("listitem");
  const averageRowCount = await averageRows.count();
  for (const date of [annualStart, annualEnd]) {
    await expect(averageRows.locator(`time[datetime="${date}"]`)).toHaveCount(
      averageRowCount,
    );
  }
  const leadingAverage = averageRows.filter({ hasText: leadingName });
  await expect(leadingAverage.getByRole("link")).toHaveAttribute(
    "href",
    `/en/parties/#party=${leadingId}`,
  );
  await expect(
    leadingAverage.getByText(percent(leading.current.share)),
  ).toBeVisible();
  expect(
    await leadingAverage.locator(".sparkline polyline").getAttribute("points"),
  ).toBe(overviewTrace);
  const leadingStart = annualPartyPolling.timeline.find(
    ({ shares }) => shares[leadingId] != null,
  )!.date;
  const leadingTrend = leadingAverage.locator(".annual-party-trend [role=img]");
  await expect(leadingTrend).toHaveAccessibleName(
    new RegExp(`Polling trend.*${englishDate(leadingStart)}`),
  );
  const trace = await leadingTrend.locator("polyline").getAttribute("points");
  const elapsed = Date.parse(leadingStart) - Date.parse(annualStart);
  const annualDuration = Date.parse(annualEnd) - Date.parse(annualStart);
  expect(Number(trace?.split(",")[0])).toBeCloseTo(
    2 + (elapsed / annualDuration) * 116,
    2,
  );
  const archive = page.getByRole("region", { name: "Survey archive" });
  const count = nationalPollArchive.length;
  const firmSurveys = nationalPollArchive.filter(
    ({ pollster }) => pollster === "YouTrend",
  );
  await expect(archive.getByRole("status")).toHaveText(
    `Surveys shown ${count} / ${count}`,
  );
  await archive
    .getByRole("combobox", { name: "Filter by pollster" })
    .selectOption("YouTrend");
  await expect(archive.getByRole("status")).toHaveText(
    `Surveys shown ${firmSurveys.length} / ${count}`,
  );
  const latestSurvey = archive.getByRole("listitem").first();
  const sourceSurvey = firmSurveys.toSorted(
    (a, b) =>
      b.publishedAt.localeCompare(a.publishedAt) || b.documentId - a.documentId,
  )[0];
  await latestSurvey.locator("summary").click();
  await expect(
    latestSurvey.getByText(String(sourceSurvey.documentId)),
  ).toBeVisible();
  await expect(
    latestSurvey
      .getByText(
        percent(
          sourceSurvey.results.find((row) => row.partyId === "it-ir-04")!.share,
        ),
      )
      .first(),
  ).toBeVisible();
  if (sourceSurvey.coalitionBallot) {
    await expect(
      latestSurvey.getByRole("heading", {
        name: "Separate coalition question",
      }),
    ).toBeVisible();
  }
  await page.getByRole("link", { name: "Italiano", exact: true }).click();
  await expect(page).toHaveURL(/\/it\/polls\/$/);
  await expect(
    page.getByRole("heading", { name: "Sondaggi nazionali" }),
  ).toBeVisible();
  await page.goto("/en/#party-polls");
  const sources = page.locator("#party-polls");
  await expect(
    sources.getByRole("rowheader", { name: "YouTrend" }).first(),
  ).toBeVisible();
  await expect(
    sources.getByText("Demo polling charts", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Demo polls", exact: true }),
  ).toHaveCount(0);
  await expect(page.locator(".polling-basis time")).toHaveAttribute(
    "datetime",
    annualEnd,
  );
  const cards = page.getByRole("region", {
    name: messages.en.topParties,
    exact: true,
  });
  await expect(cards.getByRole("listitem")).toHaveCount(8);
  await expect(cards.getByRole("heading", { level: 3 })).toHaveText(
    ranked.slice(0, 8).map(([id]) => nameOf(id)!),
  );
  await expect(cards.getByRole("heading", { name: "List A" })).toHaveCount(0);
  const fdi = cards
    .getByRole("listitem")
    .filter({ hasText: "Fratelli d'Italia" });
  await expect(
    fdi.getByRole("link", {
      name: percent(partyPolling.get("it-ir-04")!.current.share),
    }),
  ).toHaveAttribute("href", "#party-polls");
  await expect(fdi.locator(".sparkline polyline")).toHaveCount(1);
  await expect(fdi).toHaveAttribute("data-alignment", "right");
  await expect(cards.getByText("seats", { exact: true })).toHaveCount(0);
  if (ranked.slice(0, 8).some(([id]) => id === "avs")) {
    const avs = cards
      .getByRole("listitem")
      .filter({ hasText: "Alleanza Verdi e Sinistra" });
    await expect(avs.locator(".tile-logo")).toHaveAttribute(
      "src",
      "/party-logos/avs.webp",
    );
  }
  const logos = await cards.locator(".tile-logo").all();
  expect(logos).toHaveLength(
    ranked
      .slice(0, 8)
      .filter(([id]) => pollingOptions.find((option) => option.id === id)?.logo)
      .length,
  );
  for (const logo of logos) {
    await logo.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        logo.evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBeGreaterThan(0);
  }
  await expect(
    cards.getByRole("link", { name: "All parties" }),
  ).toHaveAttribute("href", "/en/parties/");
  const map = page.getByRole("region", { name: "Voting intention by area" });
  await map.getByRole("button", { name: "Local polls" }).click();
  await expect(map.getByRole("img", { name: "Italy · Regions" })).toBeVisible();
  await expect(map.locator(".map-areas path")).toHaveCount(20);
  await expect(map.locator(".map-areas path[data-unavailable]")).toHaveCount(
    15,
  );
  const legendKey = map.locator(".map-key .map-legend");
  await expect(legendKey).toContainText("No local poll");
  const unavailable = map.locator(".map-areas path[data-unavailable]").first();
  expect(
    await unavailable.evaluate((area) => {
      const pattern = area.closest("svg")?.querySelector("pattern");
      return (
        !!pattern && getComputedStyle(area).fill.includes(`#${pattern.id}`)
      );
    }),
  ).toBe(true);
  await expect(map.getByText("5/20 areas covered")).toBeVisible();
  await expect(
    map.locator('.map-areas path[data-area="19"]'),
  ).not.toHaveAttribute("data-alignment");
  await expect(
    map.getByText("Local surveys use different dates and scenarios.", {
      exact: false,
    }),
  ).toBeVisible();
  const area = map.getByRole("combobox", { name: "Select an area" });
  for (const [region, result, documentId] of [
    ["Liguria", "Fratelli d’Italia · 27.1%", 14347],
    ["Toscana", "Partito Democratico · 35.5%", 14122],
    ["Lazio", "Fratelli d’Italia · 30%", 13987],
    ["Campania", "Movimento 5 Stelle · 24.5%", 14481],
  ] as const) {
    await area.selectOption({ label: region });
    await expect(map.locator(".area-result")).toHaveText(result);
    await expect(
      map.getByRole("link", { name: `Deposit no. ${documentId}` }),
    ).toBeVisible();
  }
  await area.selectOption({ label: "Sicilia" });
  await expect(map.locator(".area-result")).toHaveText(
    "Movimento 5 Stelle · 20.5%",
  );
  await expect(
    map.getByText("Scenario with a joint centrist list"),
  ).toBeVisible();
  await expect(map.getByRole("link", { name: "BlogSicilia" })).toHaveAttribute(
    "href",
    /^https:\/\/www\.blogsicilia\.it\//,
  );
  await area.selectOption({ label: "Piemonte" });
  await expect(map.locator(".area-result")).toHaveText("No local poll");
  await map.getByRole("button", { name: "Provinces" }).click();
  await expect(map.locator(".map-areas path[data-unavailable]")).toHaveCount(
    110,
  );
  await expect(
    map.getByText("No poll available at this geographic level."),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await sources.getByRole("link", { name: "Download polling data" }).click();
  expect((await download).suggestedFilename()).toBe("national-polls.json");
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  expect(pageErrors).toEqual([]);
});

test("the municipal projection can be compared with the same area's historical result", async ({
  page,
}) => {
  await page.goto("/it/");
  const map = page.getByRole("region", {
    name: "Intenzioni di voto per territorio",
  });
  await expect(map.getByRole("button", { name: "Proiezione" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const transfer = page.waitForResponse("**/municipal-projection.json.gz");
  await map.getByRole("button", { name: "Comuni" }).click();
  expect((await transfer).ok()).toBe(true);
  await expect(map.locator(".map-areas path")).toHaveCount(7896, {
    timeout: 15000,
  });
  await expect(
    map
      .locator(".map-areas path[data-unavailable] title")
      .filter({ hasText: "Senza voto di lista nel 2022" }),
  ).toHaveCount(74);
  const search = map.getByRole("searchbox", { name: "Cerca un comune" });
  await search.fill("Roma");
  await map.getByRole("button", { name: "Roma · Roma", exact: true }).click();
  const roma = projectedResult(
    overviewProjection.groups,
    fittedMunicipalVotes(
      municipalVotes.municipalities["58091"],
      overviewProjection.fit!,
    ),
    overviewProjection.unattributedGroups,
  );
  if (roma.id === null || roma.share === null)
    throw new Error("Missing Rome estimate");
  const projectedShare = new Intl.NumberFormat("it-IT", {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(roma.share / 100);
  await expect(map.locator(".area-result")).toHaveText(
    `Roma · ${projectionLabel(roma.id, messages.it)} · ${projectedShare}`,
  );
  await map.getByText("Quote di voto proiettate").click();
  await expect(
    map.getByText("Profilo territoriale non disponibile", { exact: true }),
  ).toBeVisible();
  await expect(
    map.getByText("Quota complessiva non attribuita", { exact: true }),
  ).toBeVisible();
  await map.getByRole("button", { name: "Camera 2022" }).click();
  await expect(map.locator(".area-result")).toHaveText(
    /Roma · FRATELLI D'ITALIA CON GIORGIA MELONI · 28,6%/,
  );
  await map.getByRole("button", { name: "Sondaggi locali" }).click();
  await expect(
    map.getByRole("img", { name: "Italia · Regioni" }),
  ).toBeVisible();
  await expect(map.getByText("5/20 territori coperti")).toBeVisible();
});

test("the dashboard only displays published data and keeps the preference draft hidden", async ({
  page,
}) => {
  await page.goto("/it/");
  await expect(page.locator("#preference")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Sondaggi dimostrativi" }),
  ).toHaveCount(0);
  await expect(page.locator('a[href$="national-demo.json"]')).toHaveCount(0);
  await page.goto("/en/");
  await expect(page.locator("#preference")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Demo polls" })).toHaveCount(
    0,
  );
  await expect(page.locator('a[href$="national-demo.json"]')).toHaveCount(0);
});

test("Azione links to its congress motion in the directory and methodology", async ({
  page,
}) => {
  const source = "https://www.azione.it/mozione-nati-per-correre/";
  await page.goto("/it/parties/#party=it-ir-51");
  const drawer = page.getByRole("dialog", { name: "AZIONE" });
  await expect(drawer.getByText("Centro", { exact: true })).toBeVisible();
  await expect(
    drawer.getByRole("link", {
      name: "Mozione congressuale «Nati per Correre»",
    }),
  ).toHaveAttribute("href", source);
  await expect(
    drawer.getByRole("link", { name: "azione.it", exact: true }),
  ).toHaveAttribute("href", "https://www.azione.it/");

  await page.goto("/it/methodology/#political-orientation");
  const rule = page.locator("#ballot-option-it-ir-51");
  await expect(rule).toContainText("Centro");
  await expect(
    rule.getByRole("link", { name: "Mozione congressuale «Nati per Correre»" }),
  ).toHaveAttribute("href", source);
});

test("the party directory displays and filters the official register", async ({
  page,
}) => {
  await page.goto("/it/");
  await page
    .getByRole("navigation", { name: "Navigazione principale" })
    .getByRole("link", { name: "Partiti", exact: true })
    .click();
  await expect(page).toHaveURL(/\/it\/parties\/$/);
  const directory = page.getByRole("region", { name: "Partiti iscritti" });
  const cards = directory.locator(".party-directory-groups");
  const archive = directory.locator("#party-archive");
  const archivedParty = archive.getByRole("button", {
    name: /Dieci volte meglio/i,
  });
  await expect(cards.getByRole("listitem")).toHaveCount(50);
  await expect(directory.locator(".directory-party-mark img")).toHaveCount(61);
  await expect(archive.locator("li")).toHaveCount(11);
  await expect(archivedParty).toBeHidden();
  await directory.getByRole("link", { name: "Archivio dei partiti" }).click();
  await expect(archivedParty).toBeVisible();
  await archivedParty.click();
  const archivedDetails = page.getByRole("dialog", {
    name: /Dieci volte meglio/i,
  });
  await expect(archivedDetails.getByText("Archivio dei partiti")).toBeVisible();
  await expect(
    archivedDetails.getByRole("link", { name: "Programmi e proposte" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(archivedParty).toBeFocused();
  await archive.locator("summary").click();
  await page.goto("/it/parties/");
  const left = directory.getByRole("region", {
    name: "Sinistra e centrosinistra",
  });
  const centre = directory.getByRole("region", { name: "Centro", exact: true });
  const right = directory.getByRole("region", {
    name: "Destra e centrodestra",
  });
  await expect(left.getByRole("button").first()).toHaveAccessibleName(
    /Partito Democratico/,
  );
  await expect(
    left.getByRole("button", {
      name: /Movimento 5 Stelle.*Sinistra/i,
    }),
  ).toBeVisible();
  await expect(right.getByRole("button").first()).toHaveAccessibleName(
    /Fratelli d'Italia/,
  );
  await expect(
    centre.getByRole("button", { name: /^AZIONE\b/i }),
  ).toBeVisible();
  await expect(
    centre.getByRole("button", { name: /Südtiroler Volkspartei/ }),
  ).toBeVisible();
  await expect(
    directory
      .getByRole("region", { name: "Orientamento da verificare" })
      .getByRole("button", { name: /Forza del Popolo/ }),
  ).toBeVisible();
  const leftBox = await left.boundingBox();
  const centreBox = await centre.boundingBox();
  const rightBox = await right.boundingBox();
  if (await page.evaluate(() => matchMedia("(min-width: 64rem)").matches)) {
    expect(leftBox?.x).toBeLessThan(centreBox?.x ?? 0);
    expect(centreBox?.x).toBeLessThan(rightBox?.x ?? 0);
    expect(leftBox?.y).toBe(centreBox?.y);
    expect(centreBox?.y).toBe(rightBox?.y);
  } else {
    expect(leftBox?.x).toBe(centreBox?.x);
    expect(centreBox?.x).toBe(rightBox?.x);
    expect(leftBox?.y).toBeLessThan(centreBox?.y ?? 0);
    expect(centreBox?.y).toBeLessThan(rightBox?.y ?? 0);
  }
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  const search = directory.getByRole("searchbox", { name: "Cerca un partito" });
  const pollFilter = directory.getByRole("checkbox", {
    name: "Con dati nei sondaggi",
  });
  await pollFilter.check();
  await expect(
    directory.getByRole("button", { name: /^Südtiroler Volkspartei/i }),
  ).toHaveCount(0);
  await expect(
    directory.getByRole("button", { name: /Partito Democratico/ }),
  ).toBeVisible();
  await pollFilter.uncheck();
  await search.fill("sudtiroler volkspartei");
  const svp = directory.getByRole("button", {
    name: /^Südtiroler Volkspartei/i,
  });
  await expect(svp).toBeVisible();
  await expect(svp).toHaveAttribute("data-alignment", "centre");
  await expect(svp.locator("img")).toHaveAttribute(
    "src",
    "/party-logos/svp.webp",
  );
  await svp.click();
  const drawer = page.getByRole("dialog", { name: /^Südtiroler Volkspartei/i });
  await expect(drawer.getByText("19/IR")).toBeVisible();
  await expect(drawer.getByText("Dieter Steger")).toBeVisible();
  await expect(drawer.getByText("Via Brennero 7/A")).toBeVisible();
  await expect(drawer.locator("[data-orientation-area]")).toHaveText("Centro");
  await expect(
    drawer.getByRole("link", { name: "svp.eu", exact: true }),
  ).toHaveAttribute("href", "https://www.svp.eu/");
  await expect(
    drawer.getByRole("link", { name: "Statuto ufficiale (PDF)" }),
  ).toHaveAttribute("href", /^https:\/\/www\.parlamento\.it\//);
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(svp).toBeFocused();
  await expect(cards.getByRole("listitem")).toHaveCount(1);
  await search.fill("zzzz");
  await expect(
    directory.getByText("Nessun partito corrisponde alla ricerca."),
  ).toBeVisible();
  await search.clear();
  await directory.getByRole("button", { name: /Partito Democratico/ }).click();
  const pd = page.getByRole("dialog", { name: "Partito Democratico" });
  await expect(page).toHaveURL(/#party=it-ir-29$/);
  await expect(
    pd.getByRole("link", { name: "Programmi e proposte" }),
  ).toHaveAttribute("href", "/it/programs/?party=it-ir-29");
  const information = pd.getByRole("region", {
    name: "Informazioni sul partito",
  });
  await expect(information.getByText("Roma", { exact: true })).toBeVisible();
  await expect(
    information.getByText("Via di Sant’Andrea delle Fratte 16"),
  ).toBeVisible();
  await expect(information.getByText("Elly Schlein")).toBeVisible();
  await expect(information.getByText("Segretaria nazionale")).toBeVisible();
  await expect(
    information.locator("[data-orientation-area=left]"),
  ).toBeVisible();
  await expect(
    information.getByRole("link", {
      name: "Manifesto dei valori del Partito Democratico",
    }),
  ).toHaveAttribute(
    "href",
    "https://partitodemocratico.it/manifesto-dei-valori/",
  );
  await expect(
    information.getByRole("link", {
      name: "partitodemocratico.it",
      exact: true,
    }),
  ).toHaveAttribute("href", "https://partitodemocratico.it/");
  await expect(pd.locator('a[href*="chesdata.eu"]')).toHaveCount(0);
  await expect(
    information.getByRole("link", { name: "Fonte della sede" }),
  ).toHaveAttribute("href", "https://partitodemocratico.it/statuto/");
  await expect(
    information.getByRole("link", { name: "Fonte della carica" }),
  ).toHaveAttribute("href", /^https:\/\/partitodemocratico\.it\//);
  const pdPoll = partyPolling.get("it-ir-29")!.current;
  await expect(pd.locator(".party-drawer-share")).toHaveText(
    percent(pdPoll.share, "it-IT"),
  );
  await expect(
    pd.getByRole("img", { name: /Andamento nei sondaggi/ }),
  ).toBeVisible();
  const trend = partyPolling.get("it-ir-29")!.trend;
  const trendControl = pd.getByRole("slider", {
    name: "Andamento nei sondaggi",
  });
  await expect(trendControl).toHaveAttribute(
    "aria-valuenow",
    String(trend.length),
  );
  await trendControl.press("Home");
  await expect(trendControl).toHaveAttribute("aria-valuenow", "1");
  await expect(pd.locator(".party-trend-reading strong")).toHaveText(
    percent(trend[0].share, "it-IT"),
  );
  await trendControl.press("ArrowRight");
  await expect(trendControl).toHaveAttribute("aria-valuenow", "2");
  await trendControl.press("End");
  await expect(pd.locator(".party-trend-reading strong")).toHaveText(
    percent(pdPoll.share, "it-IT"),
  );
  await expect(
    pd.getByText(`Rilevazioni usate ${pdPoll.documents.length}`),
  ).toBeVisible();
  await pd
    .getByText("Rilevazioni incluse nella media", { exact: true })
    .click();
  const usedPolls = pd.locator(".party-poll-sources li");
  await expect(usedPolls).toHaveCount(pdPoll.documents.length);
  await expect(usedPolls).toContainText(pdPoll.documents.map(String));
  const partyUrl = page.url();
  await pd.getByRole("button", { name: "Chiudi scheda del partito" }).click();
  await expect(pd).toBeHidden();
  await expect(page).toHaveURL(/\/it\/parties\/$/);
  await page.goto(partyUrl);
  await expect(pd).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/it\/parties\/$/);
  await expect(pd).toBeHidden();
  const download = page.waitForEvent("download");
  await directory
    .getByRole("link", { name: "Scarica il registro dei partiti in JSON" })
    .click();
  expect((await download).suggestedFilename()).toBe("party-register.json");
  await directory
    .getByRole("navigation", { name: "Distribuzione per orientamento" })
    .getByRole("link", { name: /^Centro \d+$/ })
    .click();
  await expect(page).toHaveURL(/#party-group-centre$/);
  await expect(
    directory.getByRole("heading", { name: "Centro", exact: true }),
  ).toBeInViewport();
  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en\/parties\/$/);
  await expect(
    page.getByRole("heading", { name: "Registered parties" }),
  ).toBeVisible();
  await page.goto("/en/parties/#party=it-ir-02");
  const solidarity = page.getByRole("dialog");
  await expect(
    solidarity.getByRole("heading", { name: "About the party" }),
  ).toBeVisible();
  await expect(solidarity.getByText("Vizzolo Predabissi")).toBeVisible();
  await expect(solidarity.getByText("Giulio Pirovano")).toBeVisible();
  await expect(
    solidarity.getByRole("link", { name: "Leadership source" }),
  ).toHaveAttribute("href", /^https:\/\/www\.solidarieta-italia\.eu\//);
  await page.goto("/en/parties/#party=it-ir-45");
  const unresolved = page.getByRole("dialog");
  await expect(unresolved.getByText("Party archive")).toBeVisible();
  await expect(
    unresolved.getByRole("link", { name: "Programs and proposals" }),
  ).toHaveCount(0);
  await expect(
    unresolved.getByText("Leadership pending verification"),
  ).toBeVisible();
  await expect(unresolved.getByText("Classification unassigned")).toBeVisible();
  await expect(
    unresolved.getByRole("link", { name: "Archived copy" }),
  ).toHaveAttribute(
    "href",
    "https://web.archive.org/web/20220928/https://ppa-pensieroazione.com/",
  );
  await expect(
    unresolved.getByRole("link", {
      name: "Headquarters in the registered statute",
    }),
  ).toHaveAttribute("href", /#page=5$/);
});

test("the dashboard links to the bilingual electoral law guide", async ({
  page,
}) => {
  await page.goto("/it/");
  await expect(
    page
      .getByRole("navigation", { name: "Navigazione principale" })
      .getByRole("link", { name: "Simulatore" }),
  ).toHaveCount(0);
  const lawCard = page.getByRole("region", {
    name: "Legge elettorale 180/2026",
  });
  await lawCard
    .getByRole("link", { name: "Legge elettorale 180/2026" })
    .click();
  await expect(page).toHaveURL(/\/it\/electoral-law\/$/);
  await expect(
    page.getByRole("heading", { name: "Come funziona la legge elettorale" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Leggi il testo in Gazzetta Ufficiale" }),
  ).toHaveAttribute(
    "href",
    "https://www.gazzettaufficiale.it/eli/id/2026/10/09/26G00201/sg",
  );
  await expect(page.getByRole("link", { name: "Articolo 6" })).toHaveAttribute(
    "href",
    /art\.idArticolo=6&/,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);

  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en\/electoral-law\/$/);
  await expect(
    page.getByRole("heading", { name: "How Italy’s electoral law works" }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Back to the election dashboard" })
    .click();
  await expect(page).toHaveURL(/\/en\/#election-law$/);
  await expect(
    page.getByRole("region", { name: "Seat simulator" }),
  ).toBeVisible();
});

test("one polling selection drives the coalition, map, simulator and sources", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/en/");
  const selector = page.getByRole("navigation", {
    name: messages.en.homePolling.selector,
  });
  const average = selector.getByRole("link", {
    name: messages.en.homePolling.average,
  });
  const newest = selector.getByRole("link", {
    name: messages.en.homePolling.latest,
  });
  const law = page.getByRole("region", { name: messages.en.electionLaw.title });
  const map = page.getByRole("region", { name: messages.en.mapTitle });
  const simulator = page.getByRole("region", {
    name: messages.en.simulatorTitle,
  });
  const sources = page.locator("#party-polls tbody tr");
  await expect(average).toHaveAttribute("aria-current", "page");
  const averageShares = coalitionTotals(averagePolls, 2).shares!;
  const summary = page.getByRole("region", {
    name: messages.en.coalitionAverage.title,
  });
  await expect(summary.locator("dd")).toHaveText([
    percent(averageShares.centreLeft),
    percent(averageShares.centreRight),
  ]);
  await expect(
    summary.getByRole("link", { name: messages.en.methodology }),
  ).toHaveAttribute("href", "/en/methodology/#coalition-average");
  await expect(law.getByText(messages.en.homePolling.bonusBasis)).toBeVisible();
  await expect(law.locator(".law-comparison")).toHaveCount(0);
  await expect(sources).toHaveCount(averagePolls.length);
  await expect(
    map.locator(`time[datetime="${currentPollCutoff}"]`),
  ).toBeVisible();
  await expect(simulator).toHaveAttribute(
    "data-projection-as-of",
    currentPollCutoff,
  );

  await newest.click();
  await expect(page).toHaveURL(/\/en\/latest-poll\/$/);
  await expect(newest).toHaveAttribute("aria-current", "page");
  const singleShares = coalitionTotals([latestPoll], 1).shares!;
  const single = page.getByRole("region", {
    name: messages.en.homePolling.latestTitle,
  });
  await expect(single).toContainText(latestPoll.pollster);
  await expect(single.locator("dd")).toHaveText([
    percent(singleShares.centreLeft),
    percent(singleShares.centreRight),
  ]);
  const sides = [
    { id: "centre-left", share: singleShares.centreLeft },
    { id: "centre-right", share: singleShares.centreRight },
    {
      id: "other",
      share: 100 - singleShares.centreLeft - singleShares.centreRight,
    },
  ];
  await expect(law.locator(".law-bonus-status")).toHaveAttribute(
    "data-eligible",
    String(Boolean(governabilityWinner(sides, sides))),
  );
  for (const panel of [map, simulator]) {
    await expect(panel).toContainText(latestPoll.pollster);
    await expect(
      panel.locator(`time[datetime="${latestPoll.publishedAt}"]`),
    ).toBeVisible();
  }
  await expect(sources).toHaveCount(1);
  await expect(sources.first()).toContainText(latestPoll.pollster);
  const leading = latestPoll.results.toSorted((a, b) => b.share - a.share)[0];
  const leadingList = page
    .getByRole("region", { name: messages.en.topParties })
    .getByRole("listitem")
    .first();
  await expect(leadingList).toContainText(percent(leading.share));
  await expect(page.locator(".tile-trend")).toHaveCount(0);
  expect(
    await law.evaluate((panel) => panel.scrollWidth <= panel.clientWidth),
  ).toBe(true);
  await page.getByRole("link", { name: "Italiano", exact: true }).click();
  await expect(page).toHaveURL(/\/it\/latest-poll\/$/);
  await page
    .getByRole("link", { name: messages.it.homePolling.average, exact: true })
    .click();
  await expect(page).toHaveURL(/\/it\/$/);
});

test("the exported simulator starts from the national polls and can reset", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/en/#simulator");
  const simulator = page.getByRole("region", { name: "Seat simulator" });
  await expect(
    simulator.getByText("Simplified proportional scenario"),
  ).toBeVisible();
  const leadingParty = simulator.getByRole("row").filter({
    has: page.getByRole("rowheader", { name: "Fratelli d'Italia" }),
  });
  const partyIndex = overviewProjection.groups.indexOf("it-ir-04");
  const totals = overviewProjection.targets;
  const displayedShare = percent(
    (100 * totals[partyIndex]) / totals.reduce((sum, share) => sum + share, 0),
  );
  await expect(simulator.getByRole("table").locator("tbody tr")).toHaveCount(
    10,
  );
  await expect(
    leadingParty.getByRole("cell", { name: displayedShare }),
  ).toBeVisible();
  await expect(
    leadingParty.getByRole("cell", {
      name: String(allocateSeats(totals, 400)[partyIndex]),
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    simulator.getByRole("link", {
      name: /Simulator baseline from the map projection/,
    }),
  ).toHaveAttribute("href", "/en/methodology/#map-projection");
  await expect(simulator.locator(".hemicycle circle")).toHaveCount(400);
  await simulator.getByText("Adjust vote weights").click();
  await expect
    .poll(() =>
      simulator.evaluate((panel) => panel.scrollWidth <= panel.clientWidth),
    )
    .toBe(true);
  const inputs = await simulator.getByRole("spinbutton").all();
  for (const input of inputs) await input.fill("0");
  await expect(
    simulator.getByText("Enter a positive vote weight for at least one list."),
  ).toBeVisible();
  await expect(simulator.getByText("Custom vote weights")).toBeVisible();
  await inputs[0].fill("30");
  await expect(
    simulator.getByRole("cell", { name: "400", exact: true }),
  ).toBeVisible();
  await simulator.getByRole("button", { name: "Senate" }).click();
  await expect(simulator.locator(".hemicycle circle")).toHaveCount(200);
  await expect(
    simulator.getByRole("cell", { name: "200", exact: true }),
  ).toBeVisible();
  await simulator.getByRole("button", { name: "Reset votes" }).click();
  await expect(
    leadingParty.getByRole("cell", {
      name: String(allocateSeats(totals, 200)[partyIndex]),
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    leadingParty.getByRole("cell", { name: displayedShare }),
  ).toBeVisible();
  await expect(
    simulator.getByRole("link", {
      name: /Simulator baseline from the map projection/,
    }),
  ).toBeVisible();
});

test("the orientation panel and reference work in Italian and English", async ({
  page,
}) => {
  const values = [];
  for (const locale of ["it", "en"] as const) {
    const copy = messages[locale];
    await page.goto(`/${locale}/polls/`);
    const panel = page.getByRole("region", {
      name: copy.politicalOrientation.title,
    });
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute(
      "data-orientation-version",
      "orientation-v2",
    );
    await expect(panel).toContainText(copy.politicalOrientation.description);
    await expect(panel).toContainText(
      copy.politicalOrientation.unclassifiedNote,
    );
    const shares = await panel
      .locator(".orientation-row dd strong")
      .allTextContents();
    expect(shares).toHaveLength(4);
    values.push(
      shares.map((share) => Number.parseFloat(share.replace(",", "."))),
    );
    expect(
      values.at(-1)?.reduce((total, share) => total + share, 0),
    ).toBeCloseTo(100);

    await panel.getByRole("link", { name: copy.methodology }).click();
    const northernLeague = page.locator("#ballot-option-it-ir-11");
    await expect(
      northernLeague.locator("[data-orientation-area=right]").last(),
    ).toBeVisible();

    await page.goto(`/${locale}/parties/#party=it-ir-11`);
    const drawer = page.getByRole("dialog");
    await expect(drawer.locator("[data-orientation-area=right]")).toBeVisible();
    await expect(
      drawer.getByText(copy.partyPoliticalDeclaration),
    ).toBeVisible();
  }
  expect(values[0]).toEqual(values[1]);
});
