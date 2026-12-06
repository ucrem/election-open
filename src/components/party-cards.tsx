import { ArrowRight } from "lucide-react";
import Image from "next/image";
import { AnnualPartyTrend } from "@/components/annual-party-trend";
import { formatDate } from "@/lib/date-format";
import type { Locale, Messages } from "@/lib/messages";
import { methodologyHref } from "@/lib/methodology";
import { getPartyDetails } from "@/lib/party-details";
import { partyPolling } from "@/lib/party-polling";
import { partyProfiles, partySymbol } from "@/lib/party-profiles";
import type { PartyRegister } from "@/lib/party-register";

type Props = {
  locale: Locale;
  parties: PartyRegister["parties"];
  text: Messages;
};

export function PartyCards({ locale, parties, text }: Props) {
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
  const cards = parties
    .flatMap((party) => {
      const polling = partyPolling.get(party.id);
      return polling
        ? [{ party, polling, profile: partyProfiles[party.id] }]
        : [];
    })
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
        {text.partyCardDetails}
      </p>
      <ol
        className="party-cards"
        aria-labelledby="party-cards-title"
        aria-describedby="party-cards-description"
      >
        {cards.map(({ party, polling, profile }, position) => {
          const { logo } = partySymbol(party.id, party.statuteUrl);
          const alignment =
            profile?.alignment ??
            getPartyDetails(party.id, party.statuteUrl).alignment?.position;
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
                <h3 title={party.name}>{profile?.name ?? party.name}</h3>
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
                    {alignment
                      ? text.partyAlignment[alignment]
                      : text.partyAlignmentUnknown}
                  </span>
                </div>
                <p className="tile-share">
                  <strong>
                    <a
                      href="#party-polls"
                      title={`${text.partyPollAverage} · ${formatDate(text.snapshotDateFormat, polling.current.date, { dateStyle: "medium" })}`}
                    >
                      {percentage.format(polling.current.share / 100)}
                    </a>
                  </strong>
                  <span>{text.voteShare}</span>
                </p>
              </div>
              <div className="tile-trend">
                <AnnualPartyTrend
                  partyId={party.id}
                  text={text}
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
