import { coalitionTotals } from "@/lib/coalition-average";
import { territorialPolling } from "@/lib/territorial-polling";
import { ElectionExplorer } from "@/components/election-explorer";
import { ElectionLawCard } from "@/components/election-law-card";
import { ElectionMap } from "@/components/election-map";
import { JsonLd } from "@/components/json-ld";
import { PartyCards } from "@/components/party-cards";
import { PartyPollSources } from "@/components/party-poll-sources";
import { SiteHeader } from "@/components/site-header";
import { formatDate } from "@/lib/date-format";
import { messages, type Locale } from "@/lib/messages";
import { methodologyHref } from "@/lib/methodology";
import {
  municipalProjection,
  projectionLabel,
} from "@/lib/municipal-projection";
import { dashboardProjection } from "@/lib/dashboard-projection";
import { ballotLeader } from "@/lib/governability";
import { latestPollsAt, latestPublishedPoll } from "@/lib/party-polling";
import { OutboundLink } from "@/components/outbound-link";
import {
  currentPoliticalMacroareas,
  politicalMacroarea,
} from "@/lib/political-orientation-register";
import { sitePolling } from "@/lib/site-polling";
import { websiteSchema } from "@/lib/structured-data";

export async function Dashboard({
  locale,
  mode = "average",
}: {
  locale: Locale;
  mode?: "average" | "latest";
}) {
  const text = messages[locale];
  const copy = text.homePolling;
  const regionalLocale = text.snapshotDateFormat;
  const {
    analytics: { latest: latestPollDate, currentPolls },
    publicationId,
  } = await sitePolling();
  const isLatest = mode === "latest";
  const latestPoll = latestPublishedPoll(currentPolls);
  const selected = isLatest
    ? [latestPoll]
    : latestPollsAt(currentPolls, latestPollDate);
  const date = formatDate(regionalLocale, latestPollDate, {
    dateStyle: "long",
  });
  const coalition = coalitionTotals(selected, isLatest ? 1 : 2);
  const coalitionCopy = text.coalitionAverage;
  const projection = selected.length
    ? dashboardProjection(selected, latestPollDate)
    : undefined;
  const basisLabel = isLatest ? latestPoll.pollster : copy.average;
  const sides = coalition.shares
    ? [
        { id: "centre-left" as const, share: coalition.shares.centreLeft },
        { id: "centre-right" as const, share: coalition.shares.centreRight },
      ]
    : [];
  const lawResults = coalition.shares
    ? [
        ...sides,
        {
          id: "other",
          share: coalition.shares.unassigned,
        },
      ]
    : [];
  const percentage = new Intl.NumberFormat(regionalLocale, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const rounded = (share: number) => Math.round(share * 10) / 10;
  const displayLeader = ballotLeader(
    sides.map((side) => ({ ...side, share: rounded(side.share) })),
  );
  const margin =
    sides.length === 2
      ? Math.abs(rounded(sides[0].share) - rounded(sides[1].share))
      : 0;
  const points = new Intl.NumberFormat(regionalLocale, {
    maximumFractionDigits: 1,
  });
  const source = latestPoll.publicationUrl;
  const modes = [
    { id: "average", label: copy.average, href: `/${locale}/` },
    { id: "latest", label: copy.latest, href: `/${locale}/latest-poll/` },
  ];

  return (
    <>
      <JsonLd value={websiteSchema} />
      <SiteHeader locale={locale} latestPoll={isLatest} />
      <main
        id="content"
        className="page-shell"
        data-publication-id={publicationId}
        data-polling-mode={mode}
        data-projection-documents={(
          projection ?? municipalProjection
        ).polls.join(",")}
      >
        <section id="overview" aria-labelledby="page-title">
          <div className="election-page-head">
            <div className="election-title">
              <span className="italy-flag" aria-hidden="true" />
              <h1 id="page-title">{text.heroTitle}</h1>
            </div>
            <nav
              className="range-control polling-mode"
              aria-label={copy.selector}
            >
              {modes.map(({ id, label, href }) => (
                <a
                  key={id}
                  href={href}
                  aria-current={id === mode ? "page" : undefined}
                >
                  {label}
                </a>
              ))}
            </nav>
          </div>
          <section
            className="coalition-summary"
            aria-labelledby="coalition-average-title"
          >
            <div>
              <h2 id="coalition-average-title">
                {isLatest ? copy.latestTitle : coalitionCopy.title}
              </h2>
              <p className="polling-basis">
                {isLatest ? (
                  source ? (
                    <OutboundLink className="law-link" href={source}>
                      {latestPoll.pollster} · {latestPoll.commissioner}
                    </OutboundLink>
                  ) : (
                    <a className="law-link" href="#party-polls">
                      {latestPoll.pollster} · {latestPoll.commissioner}
                    </a>
                  )
                ) : selected.length ? (
                  coalitionCopy.coverage.replace(
                    "{count}",
                    String(selected.length),
                  )
                ) : (
                  copy.noEligiblePolls
                )}
                {" · "}
                <time dateTime={latestPollDate}>{date}</time>
              </p>
              {sides.length ? (
                <>
                  <dl>
                    {sides.map(({ id, share }) => (
                      <div key={id}>
                        <dt>{text.coalitionSides[id]}</dt>
                        <dd>{percentage.format(share / 100)}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="coalition-lead">
                    {displayLeader
                      ? copy.lead
                          .replace(
                            "{coalition}",
                            text.coalitionSides[displayLeader.id],
                          )
                          .replace("{points}", points.format(margin))
                      : copy.tie}
                  </p>
                </>
              ) : (
                selected.length > 0 && (
                  <p>
                    {isLatest
                      ? copy.latestUnavailable
                      : coalitionCopy.unavailable
                          .replace(
                            "{reviewed}",
                            String(coalition.sources.length),
                          )
                          .replace("{count}", String(coalition.selectedCount))}
                  </p>
                )
              )}
            </div>
            <a
              href={methodologyHref(
                locale,
                isLatest ? "coalition-latest" : "coalition-average",
              )}
              className="law-link"
            >
              {text.methodology}
            </a>
          </section>
          <div className="election-explorer">
            <PartyCards
              locale={locale}
              text={text}
              poll={isLatest ? latestPoll : undefined}
            />
            <div className="map-column">
              <ElectionMap
                locale={locale}
                text={text}
                basisLabel={basisLabel}
                municipalProjection={projection ?? municipalProjection}
                territorialPolling={territorialPolling}
                macroareas={currentPoliticalMacroareas}
                historicalCentreListMacroarea={politicalMacroarea(
                  "it-2022-list-7",
                  municipalProjection.baselineDate,
                  "joint-list",
                )}
              />
            </div>
            <div className="seat-rail">
              <ElectionLawCard
                locale={locale}
                text={text}
                results={lawResults}
              />
              {projection && (
                <ElectionExplorer
                  locale={locale}
                  pollDate={latestPollDate}
                  basisLabel={basisLabel}
                  lists={projection.groups.map((id, index) => ({
                    id,
                    name: projectionLabel(id, text),
                    share: projection.targets[index],
                    macroarea: politicalMacroarea(id),
                  }))}
                  text={text}
                />
              )}
            </div>
          </div>
        </section>
        <div className="workspace">
          <PartyPollSources locale={locale} text={text} polls={selected} />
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
