import { ArrowRight } from "lucide-react";
import Image from "next/image";
import { AnnualPartyTrend } from "@/components/annual-party-trend";
import { formatDate } from "@/lib/date-format";
import type { Locale, Messages } from "@/lib/messages";
import { methodologyHref } from "@/lib/methodology";
import { pollingOptions } from "@/lib/polling-options";
import { ballotOptionId, normalizeLabel } from "@/lib/electoral-lists";
import { orientationGroup } from "@/lib/party-alignment";
import {
  nationalMacroarea,
  orientationAt,
  orientationBallotId,
} from "@/lib/political-orientation-register";
import type { Survey } from "@/lib/party-polling";
import { sitePolling } from "@/lib/site-polling";

type Props = {
  locale: Locale;
  text: Messages;
  poll?: Survey;
};

export async function PartyCards({ locale, text, poll }: Props) {
  const {
    analytics: { averages, annual },
  } = await sitePolling();
  const percentage = new Intl.NumberFormat(text.snapshotDateFormat, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const percentagePoints = new Intl.NumberFormat(text.snapshotDateFormat, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  });
  const cards = (
    poll
      ? poll.results
          .filter(
            (row) =>
              !/^(ALTR[IE]|ALTREL|RESTO)/.test(normalizeLabel(row.label)),
          )
          .map((row) => {
            const id = ballotOptionId(row, poll.fieldworkEnd);
            const party = pollingOptions.find((option) => option.id === id) ?? {
              id: row.label,
              name: row.label,
              logo: undefined,
              alignment: undefined,
            };
            return {
              party: {
                ...party,
                alignment: orientationGroup(
                  nationalMacroarea(
                    orientationAt(orientationBallotId(row), poll.fieldworkEnd),
                  ),
                ),
              },
              polling: {
                current: {
                  share: row.share,
                  date: poll.publishedAt,
                  documents: [poll.documentId],
                },
                trend: [],
              },
            };
          })
      : pollingOptions.flatMap((party) => {
          const polling = averages.get(party.id);
          return polling ? [{ party, polling }] : [];
        })
  )
    .sort((a, b) => b.polling.current.share - a.polling.current.share)
    .slice(0, 8);

  return (
    <section
      id="parties"
      className="party-card-panel"
      aria-labelledby="party-cards-title"
    >
      <div className="rail-header">
        <h2 id="party-cards-title">{text.topParties}</h2>
        <a className="all-parties-link law-link" href={`/${locale}/parties/`}>
          {text.allParties}
          <ArrowRight size={14} aria-hidden="true" />
        </a>
      </div>
      <p className="sr-only" id="party-cards-description">
        {poll ? text.homePolling.latestLists : text.partyCardDetails}
      </p>
      <ol
        className="party-cards"
        aria-labelledby="party-cards-title"
        aria-describedby="party-cards-description"
      >
        {cards.map(({ party, polling }, position) => {
          const { logo, alignment } = party;
          const trend = polling.trend;
          const previous = trend.at(-2);
          const change = previous
            ? Number((polling.current.share - previous.share).toFixed(1))
            : 0;
          const direction = change > 0 ? "up" : change < 0 ? "down" : "flat";
          return (
            <li key={party.id} className="list-tile" data-alignment={alignment}>
              <div className="tile-name">
                <span className="tile-position" aria-hidden="true">
                  {position + 1}
                </span>
                <h3>{party.name}</h3>
              </div>
              <div className="tile-values">
                <div className="tile-identity">
                  {logo && (
                    <Image
                      className="tile-logo"
                      src={logo}
                      width={36}
                      height={36}
                      alt=""
                    />
                  )}
                  <span className="tile-alignment">
                    {alignment === "unknown"
                      ? text.partyAlignmentUnknown
                      : text.partyAlignment[alignment]}
                  </span>
                </div>
                <p className="tile-share">
                  <strong>
                    <a
                      href="#party-polls"
                      title={`${poll ? poll.pollster : text.partyPollAverage} · ${formatDate(text.snapshotDateFormat, polling.current.date, { dateStyle: "medium" })}`}
                    >
                      {percentage.format(polling.current.share / 100)}
                    </a>
                  </strong>
                  {!poll && (
                    <span>
                      {text.pollContributorCount.replace(
                        "{count}",
                        String(polling.current.documents.length),
                      )}
                    </span>
                  )}
                </p>
              </div>
              {!poll && (
                <div className="tile-trend">
                  <AnnualPartyTrend
                    partyId={party.id}
                    text={text}
                    annual={annual}
                    fillId={`overview-trend-fill-${party.id}`}
                  />
                  {previous && (
                    <span
                      className="tile-change"
                      data-direction={direction}
                      title={`${text.partyPollChange} · ${formatDate(text.snapshotDateFormat, previous.date, { dateStyle: "medium" })}`}
                    >
                      {percentagePoints.format(change)} {text.percentagePoints}
                    </span>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <a
        className="law-link methodology-card-link"
        href={methodologyHref(locale, "polling-average")}
      >
        {text.methodology}
      </a>
    </section>
  );
}
