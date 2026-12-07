"use client";

import { Clipboard, ExternalLink, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState, type RefObject } from "react";
import { OutboundLink } from "@/components/outbound-link";
import { PartySparkline } from "@/components/party-sparkline";
import { formatDate } from "@/lib/date-format";
import type { Locale, Messages } from "@/lib/messages";
import { methodologyHref } from "@/lib/methodology";
import type { PartyDetails } from "@/lib/party-details";
import type { PartyPollSummary } from "@/lib/party-polling";
import type { PartyRegister } from "@/lib/party-register";

type PollSource = {
  documentId: number;
  pollster: string;
  publishedAt: string;
  publicationUrl?: string;
  share: number;
};

export type PartyEntry = PartyRegister["parties"][number] & {
  displayName: string;
  logo?: string;
  logoSource?: string;
  details: PartyDetails;
  poll?: PartyPollSummary & { sources: PollSource[] };
};

export function partyAlignmentLabel(
  alignment: NonNullable<PartyDetails["alignment"]>,
  text: Messages,
) {
  const label = text.partyAlignment[alignment.position];
  return alignment.historical
    ? `${label} (${text.partyHistoricalAlignment})`
    : label;
}

export function PartyMark({
  party,
  text,
}: {
  party: PartyEntry;
  text: Messages;
}) {
  return (
    <span className="directory-party-mark" aria-hidden="true">
      {party.logo ? (
        <Image src={party.logo} width={52} height={52} alt="" />
      ) : (
        <span className="party-initials" title={text.partyLogoUnavailable}>
          {party.displayName
            .match(/[\p{L}\p{N}]+/gu)
            ?.slice(0, 3)
            .map((word) => word[0].toUpperCase())
            .join("")}
        </span>
      )}
    </span>
  );
}

export function PartyDrawer({
  party,
  source,
  pollArchive,
  closeButton,
  drawer,
  locale,
  text,
}: {
  party: PartyEntry;
  source: PartyRegister["source"];
  pollArchive: string;
  closeButton: RefObject<HTMLButtonElement | null>;
  drawer: RefObject<HTMLDialogElement | null>;
  locale: Locale;
  text: Messages;
}) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "manual">(
    "idle",
  );
  const regionalLocale = text.snapshotDateFormat;
  const poll = party.poll;
  const { office, leadership, alignment } = party.details;
  const previous = poll?.trend.at(-2);
  const first = poll?.trend.at(0);
  const last = poll?.trend.at(-1);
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

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("manual");
    }
  }

  return (
    <div className="party-drawer-content">
      <header className="party-drawer-header">
        <PartyMark party={party} text={text} />
        <h2 id="party-drawer-title">{party.displayName}</h2>
        <button
          ref={closeButton}
          type="button"
          className="party-drawer-close"
          aria-label={text.closePartyDetails}
          onClick={() => drawer.current?.close()}
        >
          <X size={21} aria-hidden="true" />
        </button>
      </header>
      <section
        className="party-drawer-section"
        aria-labelledby="party-drawer-information"
      >
        <h3 id="party-drawer-information">{text.partyInformation}</h3>
        <dl className="party-drawer-facts party-drawer-information">
          <div>
            <dt>{text.partyOffice}</dt>
            <dd>
              {office ? (
                <>
                  <strong>{office.city}</strong>
                  {office.address && <span>{office.address}</span>}
                  <OutboundLink className="law-link" href={office.sourceUrl}>
                    {office.fromRegisteredStatute
                      ? text.partyOfficeStatute
                      : text.partyOfficeSource}
                  </OutboundLink>
                </>
              ) : (
                <span>{text.partyOfficeUnavailable}</span>
              )}
            </dd>
          </div>
          <div>
            <dt>{text.partyLeadership}</dt>
            <dd>
              {leadership ? (
                <>
                  <strong>
                    {new Intl.ListFormat(regionalLocale).format(
                      leadership.names,
                    )}
                  </strong>
                  <span>{text.partyLeadershipRoles[leadership.role]}</span>
                  <OutboundLink
                    className="law-link"
                    href={leadership.sourceUrl}
                  >
                    {text.partyLeadershipSource}
                  </OutboundLink>
                </>
              ) : (
                <span>{text.partyLeadershipUnavailable}</span>
              )}
            </dd>
          </div>
        </dl>
      </section>
      <section
        className="party-drawer-section party-poll-section"
        aria-labelledby="party-drawer-polls"
      >
        <h3 id="party-drawer-polls">{text.partyPollAverage}</h3>
        {poll ? (
          <>
            <dl className="party-drawer-facts">
              <div>
                <dt>{text.voteShare}</dt>
                <dd className="party-drawer-share">
                  {percent.format(poll.current.share / 100)}
                </dd>
              </div>
              {previous && (
                <div>
                  <dt>{text.partyPollChange}</dt>
                  <dd>
                    {points.format(
                      Number((poll.current.share - previous.share).toFixed(1)),
                    )}{" "}
                    {text.percentagePoints}
                  </dd>
                </div>
              )}
            </dl>
            <p className="party-drawer-poll-date">
              <time dateTime={poll.current.date}>
                {formatDate(regionalLocale, poll.current.date, {
                  dateStyle: "long",
                })}
              </time>
              {" · "}
              {text.partyPollSourceCount} {poll.sources.length}
            </p>
            {first && last && first.date !== last.date && (
              <figure className="party-poll-trend">
                <figcaption>{text.partyPollTrend}</figcaption>
                <PartySparkline trend={poll.trend} text={text} wide />
                <div className="party-trend-dates">
                  {[first, last].map(({ date }) => (
                    <time key={date} dateTime={date}>
                      {formatDate(regionalLocale, date, {
                        day: "numeric",
                        month: "short",
                      })}
                    </time>
                  ))}
                </div>
              </figure>
            )}
            <details className="party-poll-sources">
              <summary>{text.partyCurrentPollSources}</summary>
              <ul>
                {poll.sources.map((item) => (
                  <li key={item.documentId}>
                    <div>
                      <strong>{item.pollster}</strong>
                      <span>
                        <time dateTime={item.publishedAt}>
                          {formatDate(regionalLocale, item.publishedAt, {
                            dateStyle: "medium",
                          })}
                        </time>
                        {" · "}
                        {item.publicationUrl ? (
                          <OutboundLink
                            className="law-link"
                            href={item.publicationUrl}
                          >
                            {text.partyPollDocument} {item.documentId}
                          </OutboundLink>
                        ) : (
                          <>
                            {text.partyPollDocument} {item.documentId}
                          </>
                        )}
                      </span>
                    </div>
                    <strong>{percent.format(item.share / 100)}</strong>
                  </li>
                ))}
              </ul>
              <OutboundLink className="law-link" href={pollArchive}>
                {text.partyPollArchive}
              </OutboundLink>
              {" · "}
              <a
                className="law-link"
                href={methodologyHref(locale, "polling-average")}
              >
                {text.methodology}
              </a>
            </details>
          </>
        ) : (
          <p>{text.partyPollingUnavailable}</p>
        )}
      </section>
      <section
        className="party-drawer-section"
        aria-labelledby="party-drawer-register"
      >
        <h3 id="party-drawer-register">{text.partyRegistryDetails}</h3>
        <dl className="party-drawer-facts">
          {party.displayName !== party.name && (
            <div>
              <dt>{text.partyOfficialName}</dt>
              <dd>{party.name}</dd>
            </div>
          )}
          <div>
            <dt>{text.partyRegistration}</dt>
            <dd>{party.id.slice("it-ir-".length)}/IR</dd>
          </div>
          <div className="party-drawer-information">
            <dt>{text.partyOrientation}</dt>
            <dd>
              {alignment ? (
                <>
                  <strong>{partyAlignmentLabel(alignment, text)}</strong>
                  <OutboundLink className="law-link" href={alignment.sourceUrl}>
                    {text.partyAlignmentSource}
                  </OutboundLink>
                </>
              ) : (
                <span>{text.partyAlignmentUnknown}</span>
              )}
            </dd>
          </div>
        </dl>
        <ul className="party-drawer-links">
          <li>
            <Link
              className="quiet-button"
              href={`/${locale}/programs/?party=${party.id}`}
            >
              {locale === "it"
                ? "Programmi e proposte"
                : "Programs and proposals"}
            </Link>
            <OutboundLink className="quiet-button" href={party.statuteUrl}>
              {text.partyStatute}
              <ExternalLink size={15} aria-hidden="true" />
            </OutboundLink>
          </li>
          <li>
            <OutboundLink className="quiet-button" href={source.url}>
              {text.partySource}
              <ExternalLink size={15} aria-hidden="true" />
            </OutboundLink>
          </li>
          {party.nameSourceUrl && (
            <li>
              <OutboundLink className="quiet-button" href={party.nameSourceUrl}>
                {text.partyNameSource}
                <ExternalLink size={15} aria-hidden="true" />
              </OutboundLink>
            </li>
          )}
          {party.logoSource ? (
            <li>
              <OutboundLink className="law-link" href={party.logoSource}>
                {text.partySymbolSource}
              </OutboundLink>
            </li>
          ) : (
            party.logo && (
              <li>
                <a
                  className="law-link"
                  href={`/${locale}/credits/#${party.id}`}
                >
                  {text.partyProfileCredits}
                </a>
              </li>
            )
          )}
        </ul>
      </section>
      <div className="party-drawer-share-link">
        <button
          type="button"
          className="quiet-button"
          onClick={() => void copyLink()}
        >
          <Clipboard size={15} aria-hidden="true" />
          {text.copyPartyLink}
        </button>
        <span role="status">
          {copyStatus === "copied" && text.partyLinkCopied}
        </span>
        {copyStatus === "manual" && (
          <input
            type="url"
            aria-label={text.copyPartyLink}
            readOnly
            value={window.location.href}
            onFocus={(event) => event.currentTarget.select()}
          />
        )}
      </div>
    </div>
  );
}
