import { ArrowDown, Scale } from "lucide-react";
import { cache } from "react";
import { CurrentCoalitionScenario } from "@/components/current-coalition-scenario";
import { OutboundLink } from "@/components/outbound-link";
import { formatDate } from "@/lib/date-format";
import { italianElectoralLaw } from "@/lib/italian-electoral-law";
import {
  ballotLeader,
  governabilitySeats,
  governabilityThreshold,
  governabilityWinner,
} from "@/lib/governability";
import type { Locale, Messages } from "@/lib/messages";
import { methodologyHref } from "@/lib/methodology";
import { POLLING_WINDOW_DAYS, selectCoalitionPoll } from "@/lib/party-polling";
import { allocateSeats as allocateByLargestRemainder } from "@/lib/seats";
import { sitePolling } from "@/lib/site-polling";

const ballotHundredths = 10_000;
const coalitionContext = cache(async () => {
  const { current: nationalPolling } = await sitePolling();
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Rome",
  });
  const latestCoalitionPoll = selectCoalitionPoll(nationalPolling.polls, today);
  const validThrough = latestCoalitionPoll
    ? new Date(
        Date.parse(latestCoalitionPoll.fieldworkEnd) +
          (POLLING_WINDOW_DAYS - 1) * 86_400_000,
      )
        .toISOString()
        .slice(0, 10)
    : today;
  const ballot = latestCoalitionPoll?.coalitionBallot;
  const results = ballot?.results ?? [];
  const eligible =
    today >= italianElectoralLaw.effectiveFrom &&
    governabilityWinner(results, results);
  const rankedResults = results.toSorted((a, b) => b.share - a.share);
  const normalizedShares = allocateByLargestRemainder(
    rankedResults.map(({ share }) => share),
    ballotHundredths,
  );
  const displayedResults = rankedResults.map((result, index) => ({
    ...result,
    shareInHundredths: normalizedShares[index],
  }));
  const leaderId = ballotLeader(results)?.id;
  const leader = displayedResults.find(({ id }) => id === leaderId);
  const [, second] = displayedResults.filter(({ id }) => id !== "other");
  const otherShare = results.find(({ id }) => id === "other")?.share ?? 0;
  const totalHundredths = normalizedShares.reduce(
    (sum, share) => sum + share,
    0,
  );
  return {
    latestCoalitionPoll,
    validThrough,
    ballot,
    eligible,
    displayedResults,
    leader,
    second,
    otherShare,
    totalHundredths,
  };
});

function coalitionVoteLabels(text: Messages) {
  const coalitionNames: Partial<Record<string, string>> = {
    "centre-left": text.partyAlignment["centre-left"],
    "centre-right": text.partyAlignment["centre-right"],
    other: text.electionLaw.other,
  };
  const percent = new Intl.NumberFormat(text.snapshotDateFormat, {
    style: "percent",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return {
    name: ({ id, label }: { id: string; label: string }) =>
      coalitionNames[id] ?? label,
    share: (hundredths: number) =>
      percent.format(hundredths / ballotHundredths),
  };
}

export async function ElectionLawSummary({ text }: { text: Messages }) {
  const { latestCoalitionPoll, leader, validThrough } =
    await coalitionContext();
  if (!latestCoalitionPoll || !leader) return null;

  const copy = text.electionLaw;
  const { name, share } = coalitionVoteLabels(text);
  return (
    <CurrentCoalitionScenario lastDay={validThrough}>
      <aside className="mobile-law-summary" aria-label={copy.comparison}>
        <div>
          <p>{copy.leading}</p>
          <strong>
            {name(leader)} · {share(leader.shareInHundredths)}
          </strong>
          <p>
            {latestCoalitionPoll.pollster} {copy.pollSource}{" "}
            {latestCoalitionPoll.commissioner} ·{" "}
            <time dateTime={latestCoalitionPoll.publishedAt}>
              {formatDate(
                text.snapshotDateFormat,
                latestCoalitionPoll.publishedAt,
                {
                  dateStyle: "medium",
                },
              )}
            </time>
          </p>
        </div>
        <a href="#election-law" className="law-link">
          {copy.summaryLink}
          <ArrowDown size={14} aria-hidden="true" />
        </a>
      </aside>
    </CurrentCoalitionScenario>
  );
}

export async function ElectionLawCard({
  locale,
  text,
}: {
  locale: Locale;
  text: Messages;
}) {
  const {
    latestCoalitionPoll,
    validThrough,
    ballot,
    eligible,
    displayedResults,
    leader,
    second,
    otherShare,
    totalHundredths,
  } = await coalitionContext();
  const copy = text.electionLaw;
  const { name, share } = coalitionVoteLabels(text);
  const points = new Intl.NumberFormat(text.snapshotDateFormat, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: "always",
  });

  return (
    <section
      id="election-law"
      className="seat-panel law-panel"
      aria-labelledby="election-law-title"
    >
      <div className="rail-header seat-header">
        <span className="seat-icon">
          <Scale size={19} aria-hidden="true" />
        </span>
        <div>
          <h2 id="election-law-title">
            <a className="law-link" href={`/${locale}/electoral-law/`}>
              {copy.title}
            </a>
          </h2>
          <p>
            {copy.comparison}{" "}
            <a
              className="law-link"
              href={methodologyHref(locale, "coalition-scenario")}
            >
              {text.methodology}
            </a>
          </p>
        </div>
      </div>
      {ballot && latestCoalitionPoll ? (
        <CurrentCoalitionScenario
          lastDay={validThrough}
          expired={<p className="law-footer">{copy.noPoll}</p>}
        >
          <div className="law-leader">
            <div>
              <p>{copy.leading}</p>
              <strong>{leader ? name(leader) : copy.noLeader}</strong>
            </div>
            {leader && (
              <div className="law-leader-share">
                <strong>{share(leader.shareInHundredths)}</strong>
              </div>
            )}
            {leader && second && second.share >= otherShare && (
              <p className="law-lead">
                {points.format(
                  (leader.shareInHundredths - second.shareInHundredths) / 100,
                )}{" "}
                {copy.leadOver} {name(second)}
              </p>
            )}
          </div>
          <div className="law-comparison">
            <p
              className="law-threshold"
              style={{ marginInlineStart: `${governabilityThreshold}%` }}
            >
              <strong>{governabilityThreshold}%</strong>
              <span>{copy.threshold}</span>
            </p>
            <ul>
              {displayedResults.map(({ id, label, shareInHundredths }) => (
                <li key={id} data-side={id}>
                  <div className="law-vote">
                    <span>{name({ id, label })}</span>
                    <strong>{share(shareInHundredths)}</strong>
                  </div>
                  <div className="law-track" aria-hidden="true">
                    <span style={{ width: `${shareInHundredths / 100}%` }} />
                    {id !== "other" && (
                      <i style={{ left: `${governabilityThreshold}%` }} />
                    )}
                  </div>
                </li>
              ))}
              <li className="law-vote law-total">
                <span>{copy.total}</span>
                <strong>{share(totalHundredths)}</strong>
              </li>
            </ul>
            <p className="law-normalisation">{copy.normalised}</p>
            {displayedResults.some(
              ({ id }) => id === "centre-left" || id === "centre-right",
            ) && <p className="mt-2">{copy.compositionNote}</p>}
          </div>
          <div className="law-bonus">
            <div className="law-bonus-heading">
              <h3>{copy.bonus}</h3>
              <span>{copy.scenario}</span>
            </div>
            <p className="law-bonus-status" data-eligible={Boolean(eligible)}>
              {eligible
                ? copy.qualifies
                : leader
                  ? copy.doesNotQualify
                  : copy.undetermined}
            </p>
            {eligible && (
              <>
                <dl>
                  <div>
                    <dt>{text.camera}</dt>
                    <dd>+{governabilitySeats.camera}</dd>
                  </div>
                  <div>
                    <dt>{text.senato}</dt>
                    <dd>+{governabilitySeats.senato}</dd>
                  </div>
                </dl>
                <p>{copy.caps}</p>
              </>
            )}
            <p>{copy.assumption}</p>
            <p>{copy.rule}</p>
            <p>{copy.pollUncertainty}</p>
          </div>
          <footer className="law-footer">
            <OutboundLink className="law-link" href={ballot.publicationUrl}>
              {latestCoalitionPoll.pollster} {copy.pollSource}{" "}
              {latestCoalitionPoll.commissioner}
              {" · "}
              <time dateTime={latestCoalitionPoll.publishedAt}>
                {formatDate(
                  text.snapshotDateFormat,
                  latestCoalitionPoll.publishedAt,
                  { dateStyle: "long" },
                )}
              </time>
            </OutboundLink>
            <p>
              {copy.fieldworkEnd}{" "}
              <time dateTime={latestCoalitionPoll.fieldworkEnd}>
                {formatDate(
                  text.snapshotDateFormat,
                  latestCoalitionPoll.fieldworkEnd,
                  { dateStyle: "long" },
                )}
              </time>
            </p>
          </footer>
        </CurrentCoalitionScenario>
      ) : (
        <p className="law-footer">{copy.noPoll}</p>
      )}
    </section>
  );
}
