import { coalitionAverage } from "@/lib/coalition-average";
import { territorialPolling } from "@/lib/territorial-polling";
import { ElectionExplorer } from "@/components/election-explorer";
import { ElectionLawCard } from "@/components/election-law-card";
import { ElectionMap } from "@/components/election-map";
import { JsonLd } from "@/components/json-ld";
import { PartyCards } from "@/components/party-cards";
import { PartyPollSources } from "@/components/party-poll-sources";
import { PoliticalOrientation } from "@/components/political-orientation";
import { SiteHeader } from "@/components/site-header";
import { formatDate } from "@/lib/date-format";
import { messages, type Locale } from "@/lib/messages";
import { methodologyHref } from "@/lib/methodology";
import {
  municipalProjection,
  projectionLabel,
} from "@/lib/municipal-projection";
import { sitePolling } from "@/lib/site-polling";
import { websiteSchema } from "@/lib/structured-data";

const simulatorColors: Record<string, string> = {
  "it-ir-04": "#86b6ff",
  "it-ir-29": "#f38c9a",
  "it-ir-63": "#f3ca74",
  "it-ir-20": "#59d1e4",
  "it-ir-41": "#75bf90",
  "it-ir-47": "#dda9ed",
  "it-ir-78": "#7f8af2",
  avs: "#4ed8ae",
  "centre-lists": "#c5a1ff",
  other: "#a7adb9",
};

export async function Dashboard({ locale }: { locale: Locale }) {
  const text = messages[locale];
  const regionalLocale = text.snapshotDateFormat;
  const {
    analytics: { latest: latestPollDate, currentPolls },
    publicationId,
  } = await sitePolling();
  const date = formatDate(regionalLocale, latestPollDate, {
    dateStyle: "long",
  });
  const average = coalitionAverage(currentPolls, latestPollDate);
  const coalitionCopy = text.coalitionAverage;
  const percentage = new Intl.NumberFormat(regionalLocale, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  return (
    <>
      <JsonLd value={websiteSchema} />
      <SiteHeader locale={locale} />
      <main
        id="content"
        className="page-shell"
        data-publication-id={publicationId}
      >
        <section id="overview" aria-labelledby="page-title">
          <div className="election-page-head">
            <div className="election-title">
              <span className="italy-flag" aria-hidden="true" />
              <h1 id="page-title">{text.heroTitle}</h1>
            </div>
            <div className="page-context">
              <p>
                <span>{text.updated}</span>{" "}
                <time dateTime={latestPollDate}>{date}</time>
              </p>
            </div>
          </div>
          <section
            className="coalition-summary"
            aria-labelledby="coalition-average-title"
          >
            <div>
              <h2 id="coalition-average-title">{coalitionCopy.title}</h2>
              {average.shares ? (
                <>
                  <dl>
                    <div>
                      <dt>{text.partyAlignment["centre-left"]}</dt>
                      <dd>
                        {percentage.format(average.shares.centreLeft / 100)}
                      </dd>
                    </div>
                    <div>
                      <dt>{text.partyAlignment["centre-right"]}</dt>
                      <dd>
                        {percentage.format(average.shares.centreRight / 100)}
                      </dd>
                    </div>
                  </dl>
                  <p>
                    {coalitionCopy.coverage.replace(
                      "{count}",
                      String(average.selectedCount),
                    )}
                  </p>
                </>
              ) : (
                <p>
                  {coalitionCopy.unavailable
                    .replace("{reviewed}", String(average.sources.length))
                    .replace("{count}", String(average.selectedCount))}
                </p>
              )}
            </div>
            <a
              href={methodologyHref(locale, "coalition-average")}
              className="law-link"
            >
              {text.methodology}
            </a>
          </section>
          <div className="election-explorer">
            <PartyCards locale={locale} text={text} />
            <div className="map-column">
              <ElectionMap
                locale={locale}
                text={text}
                municipalProjection={municipalProjection}
                territorialPolling={territorialPolling}
              />
              <PoliticalOrientation locale={locale} text={text} />
            </div>
            <div className="seat-rail">
              <ElectionLawCard locale={locale} text={text} />
              <ElectionExplorer
                locale={locale}
                pollDate={municipalProjection.asOf}
                lists={municipalProjection.groups.map((id, index) => ({
                  id,
                  name: projectionLabel(id, text),
                  share: municipalProjection.targets[index],
                  color: simulatorColors[id] ?? "#a7adb9",
                }))}
                text={text}
              />
            </div>
          </div>
        </section>
        <div className="workspace">
          <PartyPollSources locale={locale} text={text} />
        </div>
      </main>
      <footer className="site-footer">
        <div className="page-shell">
          <span className="footer-tagline">
            Open data. Transparent elections.
          </span>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            <a className="law-link" href={`/${locale}/changelog/`}>
              Changelog
            </a>
            <a className="law-link" href={`/${locale}/credits/`}>
              {text.credits}
            </a>
          </div>
          <span>{text.about}</span>
        </div>
      </footer>
    </>
  );
}
