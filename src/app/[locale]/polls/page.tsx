import {
  ArrowDownRight,
  ArrowDownToLine,
  ArrowUpRight,
  CalendarRange,
  Landmark,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { AnnualPartyTrend } from "@/components/annual-party-trend";
import { PollArchive } from "@/components/poll-archive";
import { PollChangeChart, PollCoverageChart } from "@/components/poll-insights";
import { PollTrendComparison } from "@/components/poll-trend-comparison";
import { PollsterComparison } from "@/components/pollster-comparison";
import { SiteHeader } from "@/components/site-header";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/date-format";
import { isLocale, messages } from "@/lib/messages";
import { methodologyHref } from "@/lib/methodology";
import { getPartyDetails } from "@/lib/party-details";
import {
  annualPartyPolling,
  nationalPolling,
  nationalPollingHistoryPath,
  nationalPollingPath,
  partyAverageTrend,
  partyPolling,
  pollDateRange,
  pollInsights,
  pollingWindowStart,
} from "@/lib/party-polling";
import { partyProfiles, partySymbol } from "@/lib/party-profiles";
import { partyRegister } from "@/lib/party-register";

type Props = { params: Promise<{ locale: string }> };

const partyPollColors: Partial<Record<string, string>> = {
  "it-ir-04": "#86b6ff",
  "it-ir-29": "#f38c9a",
  "it-ir-63": "#f3ca74",
  "it-ir-20": "#59c7ef",
  "it-ir-78": "#879cfb",
  "it-ir-41": "#b2d8ff",
  "it-ir-51": "#f1abcb",
  "it-ir-52": "#edba80",
  "it-ir-47": "#ffab94",
  "it-ir-56": "#579ff4",
  "it-ir-05": "#ff6d83",
  "it-ir-67": "#94cfe6",
};

const pollAlignmentColors = {
  left: "#f38c9a",
  "centre-left": "#f5a1aa",
  centre: "#f3ca74",
  "centre-right": "#93c7ff",
  right: "#86b6ff",
  "cross-spectrum": "#8bcac4",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const text = messages[locale];
  return {
    title: `${text.nationalPollsTitle} | ElectionOpen`,
    description: text.nationalPollsDescription,
    alternates: {
      canonical: `/${locale}/polls/`,
      languages: { it: "/it/polls/", en: "/en/polls/" },
    },
  };
}

export default async function PollsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const text = messages[locale];
  const regionalLocale = text.snapshotDateFormat;
  const surveys = nationalPolling.polls.toSorted(
    (a, b) =>
      b.publishedAt.localeCompare(a.publishedAt) ||
      b.fieldworkEnd.localeCompare(a.fieldworkEnd) ||
      b.documentId - a.documentId,
  );
  const polledIds = new Set(
    annualPartyPolling.timeline.flatMap(({ shares }) => Object.keys(shares)),
  );
  const polledParties = partyRegister.parties
    .flatMap((party) => {
      if (!polledIds.has(party.id)) return [];
      const position = getPartyDetails(party.id, party.statuteUrl).alignment
        ?.position;
      return [
        {
          id: party.id,
          name: partyProfiles[party.id]?.name ?? party.name,
          logo: partySymbol(party.id, party.statuteUrl).logo,
          average: partyPolling.get(party.id),
          color:
            partyPollColors[party.id] ??
            (position ? pollAlignmentColors[position] : "#a4b7c8"),
        },
      ];
    })
    .sort(
      (a, b) =>
        (b.average?.current.share ?? -1) - (a.average?.current.share ?? -1) ||
        a.name.localeCompare(b.name, "it"),
    );
  const averages = polledParties.flatMap(({ average, ...party }) =>
    average ? [{ ...party, average }] : [],
  );
  const percent = new Intl.NumberFormat(regionalLocale, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const points = new Intl.NumberFormat(regionalLocale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  });
  const barMax = Math.max(
    10,
    Math.ceil((averages[0]?.average.current.share ?? 0) / 10) * 10,
  );
  const barStep = barMax === 10 ? 5 : barMax <= 40 ? 10 : 20;
  const barTicks = Array.from(
    { length: Math.ceil(barMax / barStep) },
    (_, index) => index * barStep,
  ).concat(barMax);
  const latest = surveys[0].publishedAt;
  const { range, timeline } = annualPartyPolling;
  const dateInterval = new Intl.DateTimeFormat(regionalLocale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const periods = ([3, 6, 12] as const).map((months) => {
    const period = pollDateRange(range.end, months);
    return {
      months,
      range: period,
      description: text.pollComparisonDescriptions[months],
      label: dateInterval.formatRange(
        new Date(period.start),
        new Date(period.end),
      ),
    };
  });
  const leadingParties = averages.slice(0, 6);
  const nationalChanges = leadingParties
    .flatMap(({ id, name, color, average }) => {
      const previous = pollInsights.previousAverages.get(id);
      return previous
        ? [{ id, name, color, change: average.current.share - previous.share }]
        : [];
    })
    .sort((a, b) => b.change - a.change);
  const byPollster = leadingParties.flatMap(({ id, name, color }) => {
    const readings = pollInsights.latestByPollster
      .flatMap((poll) => {
        const result = poll.results.find((result) => result.partyId === id);
        return result
          ? [
              {
                pollster: poll.pollster,
                date: poll.publishedAt,
                share: result.share,
              },
            ]
          : [];
      })
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) || a.pollster.localeCompare(b.pollster),
      );
    return readings.length ? [{ id, name, color, readings }] : [];
  });

  return (
    <>
      <SiteHeader locale={locale} page="polls/" />
      <main id="content" className="page-shell polling-page">
        <header className="polling-page-heading">
          <div>
            <p className="polling-country">
              <span className="italy-flag" aria-hidden="true" />
              {text.country}
            </p>
            <h1>{text.nationalPollsTitle}</h1>
            <p className="polling-intro">{text.nationalPollsDescription}</p>
          </div>
          <div className="polling-page-actions">
            <p>
              {text.nationalPollsAsOf}{" "}
              <time dateTime={latest}>
                {formatDate(regionalLocale, latest, { dateStyle: "long" })}
              </time>
            </p>
            <div>
              <a className="quiet-button" href={nationalPollingPath} download>
                <ArrowDownToLine size={16} aria-hidden="true" />
                {text.downloadPartyPolls}
              </a>
              <a className="quiet-button" href={nationalPolling.sourceUrl}>
                {text.partyPollArchive}
                <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            </div>
          </div>
        </header>
        <PollTrendComparison
          methodologyUrl={methodologyHref(locale, "polling-trends")}
          parties={polledParties.map(({ id, name, color }) => ({
            id,
            name,
            color,
          }))}
          timeline={timeline}
          periods={periods}
          text={text}
        />
        <div className="poll-insight-grid">
          <PollChangeChart
            methodologyUrl={methodologyHref(locale, "polling-trends")}
            parties={nationalChanges}
            rangeLabel={dateInterval.formatRange(
              new Date(pollInsights.previousDate),
              new Date(latest),
            )}
            text={text}
          />
          {byPollster.length > 0 && (
            <PollsterComparison
              parties={byPollster}
              text={text}
              methodologyUrl={methodologyHref(locale, "polling-trends")}
            />
          )}
        </div>
        <PollCoverageChart
          methodologyUrl={methodologyHref(locale, "polling-trends")}
          months={pollInsights.monthlyPublications}
          text={text}
        />
        <div className="polling-layout">
          <Card
            className="polling-panel poll-average-panel"
            aria-labelledby="poll-average-title"
          >
            <div className="polling-panel-heading">
              <div>
                <h2 id="poll-average-title">{text.partyPollAverage}</h2>
                <p>{text.pollSharesBase}</p>
                <p className="poll-average-window">
                  <CalendarRange size={15} aria-hidden="true" />
                  <span>{text.pollAverageWindow}</span>
                  <strong>
                    {dateInterval.formatRange(
                      new Date(pollingWindowStart(latest)),
                      new Date(latest),
                    )}
                  </strong>
                </p>
              </div>
              <a
                className="law-link"
                href={methodologyHref(locale, "polling-average")}
              >
                {text.methodology}
              </a>
            </div>
            <div
              className="poll-average-board"
              style={
                {
                  "--poll-bar-step": `${(barStep / barMax) * 100}%`,
                } as CSSProperties
              }
            >
              <div className="poll-average-columns" aria-hidden="true">
                <span>{text.pollAverageParty}</span>
                <div className="poll-average-scale">
                  {barTicks.map((tick) => (
                    <span
                      key={tick}
                      style={{ insetInlineStart: `${(tick / barMax) * 100}%` }}
                    >
                      {tick}%
                    </span>
                  ))}
                </div>
                <span>{text.pollAverageTrend}</span>
                <span>{text.voteShare}</span>
              </div>
              <ul className="poll-average-list">
                {averages.map(({ id, name, logo, average, color }) => {
                  const share = average.current.share;
                  const previous = partyAverageTrend(id, average.trend).at(-2);
                  const change =
                    previous && Number((share - previous.share).toFixed(1));
                  const direction =
                    change === undefined || change === 0
                      ? undefined
                      : change > 0
                        ? "up"
                        : "down";
                  return (
                    <li
                      key={id}
                      className="poll-average-row"
                      style={{ "--poll-party-color": color } as CSSProperties}
                    >
                      <a
                        className="poll-average-party"
                        href={`/${locale}/parties/#party=${id}`}
                      >
                        <span className="poll-average-logo" aria-hidden="true">
                          {logo ? (
                            <Image src={logo} width={34} height={34} alt="" />
                          ) : (
                            <Landmark size={17} />
                          )}
                        </span>
                        <span>{name}</span>
                      </a>
                      <div className="poll-average-track" aria-hidden="true">
                        <span style={{ width: `${(share / barMax) * 100}%` }} />
                      </div>
                      <div className="poll-average-trend">
                        <AnnualPartyTrend
                          partyId={id}
                          text={text}
                          fillId={`poll-average-fill-${id}`}
                        />
                      </div>
                      <div className="poll-average-value">
                        <strong>{percent.format(share / 100)}</strong>
                        <span
                          className="poll-average-change"
                          data-direction={direction}
                        >
                          <span className="sr-only">
                            {change === undefined
                              ? text.pollTrendUnavailable
                              : `${text.pollVariation} `}
                          </span>
                          {direction === "up" && (
                            <ArrowUpRight size={12} aria-hidden="true" />
                          )}
                          {direction === "down" && (
                            <ArrowDownRight size={12} aria-hidden="true" />
                          )}
                          {change === undefined ? (
                            <span aria-hidden="true">—</span>
                          ) : (
                            `${points.format(change)} ${text.percentagePoints}`
                          )}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
            <p className="poll-average-note">
              {text.pollBarScale} · 0–{barMax}%. {text.pollChartNote}
            </p>
          </Card>
          <PollArchive
            surveys={surveys}
            text={text}
            methodologyUrl={methodologyHref(locale, "sources")}
          />
        </div>
        <Card
          id="poll-methodology"
          className="polling-method"
          aria-labelledby="poll-methodology-title"
        >
          <h2 id="poll-methodology-title">{text.methodTitle}</h2>
          <p>{text.partyPollMethod}</p>
          <a
            className="law-link"
            href={methodologyHref(locale, "polling-average")}
          >
            {text.methodology}
          </a>
          <p>
            {text.pollComparisonMethod}{" "}
            <a className="law-link" href={nationalPollingHistoryPath} download>
              {text.downloadPollHistory}
            </a>
          </p>
        </Card>
      </main>
    </>
  );
}
