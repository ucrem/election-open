"use client";

import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  Clipboard,
  ExternalLink,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState, type RefObject } from "react";
import { OutboundLink } from "@/components/outbound-link";
import { PartyDrawerTrend } from "@/components/party-drawer-trend";
import { formatDate } from "@/lib/date-format";
import type { Locale, Messages } from "@/lib/messages";
import { methodologyHref } from "@/lib/methodology";
import type { PartyDetails } from "@/lib/party-details";
import type { PartyPollSummary } from "@/lib/party-polling";
import type { PartyRegister } from "@/lib/party-register";

type PollSource = {
  documentId: number;
  depositId?: number;
  pollster: string;
  publishedAt: string;
  publicationUrl?: string;
  share: number;
};

export type PartyEntry = PartyRegister["parties"][number] & {
  active: boolean;
  displayName: string;
  logo?: string;
  logoSource?: string;
  details: PartyDetails;
  poll?: PartyPollSummary & { sources: PollSource[] };
};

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
  const {
    websiteUrl,
    websiteArchiveUrl,
    office,
    leadership,
    macroarea,
    orientationSources,
    declaration,
    electoralAlignment,
    relationships,
  } = party.details;
  const previous = poll?.trend.at(-2);
  const change =
    poll && previous
      ? Number((poll.current.share - previous.share).toFixed(1))
      : undefined;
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
      {!party.active && (
        <p className="text-sm text-muted">{text.partyArchiveTitle}</p>
      )}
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
          <div>
            <dt>{text.partyOrientation}</dt>
            <dd className="party-drawer-alignment">
              <strong data-orientation-area={macroarea}>
                {macroarea === "unclassified"
                  ? text.partyAlignmentUnknown
                  : text.partyAlignment[macroarea]}
              </strong>
              {orientationSources.map((source) => (
                <OutboundLink
                  key={source.url}
                  className="law-link"
                  href={source.url}
                >
                  {source.title}
                </OutboundLink>
              ))}
            </dd>
          </div>
          {declaration && (
            <div>
              <dt>{text.partyPoliticalDeclaration}</dt>
              <dd>
                <OutboundLink
                  className="law-link"
                  href={declaration.source.url}
                >
                  {declaration.text[locale] ?? text.partyDeclarationItalian}
                </OutboundLink>
              </dd>
            </div>
          )}
          {electoralAlignment && (
            <div>
              <dt>{text.partyRelationships.coalition}</dt>
              <dd>
                <OutboundLink
                  className="law-link"
                  href={electoralAlignment.source.url}
                >
                  {electoralAlignment.text[locale] ??
                    text.partyDeclarationItalian}
                </OutboundLink>
              </dd>
            </div>
          )}
          {(["coalition", "group", "majority"] as const).map((dimension) => {
            if (dimension === "coalition" && electoralAlignment) return null;
            const fact = relationships?.[dimension];
            return (
              <div key={dimension}>
                <dt>{text.partyRelationships[dimension]}</dt>
                <dd>
                  {fact?.status === "verified" ? (
                    <>
                      <OutboundLink className="law-link" href={fact.source}>
                        {fact.value}
                      </OutboundLink>
                      {" · "}
                      <time dateTime={fact.observedOn}>
                        {formatDate(regionalLocale, fact.observedOn, {
                          dateStyle: "medium",
                        })}
                      </time>
                    </>
                  ) : (
                    text.partyRelationshipUnknown
                  )}
                </dd>
              </div>
            );
          })}
          <div>
            <dt>{text.partyWebsite}</dt>
            <dd>
              {websiteUrl ? (
                <OutboundLink
                  className="law-link party-drawer-website"
                  href={websiteUrl}
                >
                  {new URL(websiteUrl).hostname.replace(/^www\./, "")}
                  <ExternalLink size={13} aria-hidden="true" />
                </OutboundLink>
              ) : websiteArchiveUrl ? (
                <OutboundLink
                  className="law-link party-drawer-website"
                  href={websiteArchiveUrl}
                >
                  {text.partyWebsiteArchive}
                  <ExternalLink size={13} aria-hidden="true" />
                </OutboundLink>
              ) : (
                <span>{text.partyWebsiteUnavailable}</span>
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
            <dl className="party-poll-metrics">
              <div>
                <dt>{text.voteShare}</dt>
                <dd className="party-drawer-share">
                  {percent.format(poll.current.share / 100)}
                </dd>
              </div>
              {change !== undefined && (
                <div>
                  <dt>{text.partyPollChange}</dt>
                  <dd
                    className="party-poll-change"
                    data-direction={
                      change > 0 ? "up" : change < 0 ? "down" : "flat"
                    }
                  >
                    {change > 0 && (
                      <ArrowUpRight size={16} aria-hidden="true" />
                    )}
                    {change < 0 && (
                      <ArrowDownRight size={16} aria-hidden="true" />
                    )}
                    {points.format(change)} {text.percentagePoints}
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
              <span>
                {text.partyPollSourceCount} {poll.sources.length}
              </span>
            </p>
            {poll.trend.length > 1 &&
              poll.trend[0].date !== poll.trend.at(-1)?.date && (
                <PartyDrawerTrend
                  trend={poll.trend}
                  text={text}
                  percent={percent}
                />
              )}
            <details className="party-poll-sources">
              <summary>
                {text.partyCurrentPollSources}
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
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
                            {item.depositId
                              ? `${text.partyPollDocument} ${item.depositId}`
                              : text.partyPollDirectSource}
                          </OutboundLink>
                        ) : (
                          <>
                            {item.depositId
                              ? `${text.partyPollDocument} ${item.depositId}`
                              : text.partyPollDirectSource}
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
        <dl className="party-drawer-facts party-drawer-registry">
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
        </dl>
        <ul className="party-drawer-links">
          {party.active && (
            <li>
              <Link
                className="quiet-button"
                href={`/${locale}/programs/?party=${party.id}`}
              >
                {locale === "it"
                  ? "Programmi e proposte"
                  : "Programs and proposals"}
              </Link>
            </li>
          )}
          <li>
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
