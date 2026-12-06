import { ElectionExplorer } from "@/components/election-explorer";
import {
  ElectionLawCard,
  ElectionLawSummary,
} from "@/components/election-law-card";
import { ElectionMap } from "@/components/election-map";
import { PartyCards } from "@/components/party-cards";
import { PartyPollSources } from "@/components/party-poll-sources";
import { SiteHeader } from "@/components/site-header";
import { formatDate } from "@/lib/date-format";
import { locales, messages, type Locale } from "@/lib/messages";
import {
  municipalProjection,
  projectionLabel,
} from "@/lib/municipal-projection";
import { nationalPolling } from "@/lib/party-polling";
import { partyRegister } from "@/lib/party-register";
import { siteOrigin } from "@/lib/seo";

const websiteSchema = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": new URL("/#website", siteOrigin).href,
  name: "ElectionOpen",
  url: new URL("/", siteOrigin).href,
  inLanguage: locales,
}).replace(/</g, "\\u003c");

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

export function Dashboard({ locale }: { locale: Locale }) {
  const text = messages[locale];
  const regionalLocale = text.snapshotDateFormat;
  const latestPollDate = nationalPolling.polls.reduce(
    (latest, poll) => (poll.publishedAt > latest ? poll.publishedAt : latest),
    "",
  );
  const date = formatDate(regionalLocale, latestPollDate, {
    dateStyle: "long",
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: websiteSchema }}
      />
      <SiteHeader locale={locale} />
      <main id="content" className="page-shell">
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
          <ElectionLawSummary text={text} />
          <div className="election-explorer">
            <PartyCards
              locale={locale}
              parties={partyRegister.parties}
              text={text}
            />
            <ElectionMap locale={locale} text={text} />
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
