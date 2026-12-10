"use client";

import { ArrowUpRight, ChevronDown } from "lucide-react";
import { useState } from "react";
import { OutboundLink } from "@/components/outbound-link";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/date-format";
import type { Messages } from "@/lib/messages";
import type { Survey } from "@/lib/party-polling";

function PollResultList({
  results,
  percent,
}: {
  results: Survey["results"];
  percent: Intl.NumberFormat;
}) {
  return (
    <dl className="poll-result-list">
      {results.map(({ label, share }, index) => (
        <div key={`${index}-${label}`}>
          <dt>{label}</dt>
          <dd>{percent.format(share / 100)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PollArchive({
  surveys,
  localPreviewIds,
  methodologyUrl,
  text,
}: {
  surveys: Survey[];
  localPreviewIds?: number[];
  methodologyUrl: string;
  text: Messages;
}) {
  const [pollster, setPollster] = useState("");
  const regionalLocale = text.snapshotDateFormat;
  const pollsters = [...new Set(surveys.map((survey) => survey.pollster))].sort(
    (a, b) => a.localeCompare(b, regionalLocale),
  );
  const visible = surveys.filter(
    (survey) => !pollster || survey.pollster === pollster,
  );
  const previewIds = new Set(localPreviewIds);
  const visiblePreviews = visible.filter((poll) =>
    previewIds.has(poll.documentId),
  ).length;
  const integer = new Intl.NumberFormat(regionalLocale);
  const percent = new Intl.NumberFormat(regionalLocale, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  });
  const date = (value: string) =>
    formatDate(regionalLocale, value, { dateStyle: "medium" });

  return (
    <Card
      id="poll-archive"
      className="polling-panel"
      aria-labelledby="poll-archive-title"
    >
      <div className="polling-panel-heading">
        <div>
          <h2 id="poll-archive-title">{text.pollArchiveTitle}</h2>
          <p role="status">
            {text.pollArchiveCount} {visible.length} / {surveys.length}
            {visiblePreviews > 0 &&
              ` · ${visiblePreviews} ${text.pollArchiveLocalPreview}`}
          </p>
        </div>
        <label className="poll-archive-filter">
          <span className="sr-only">{text.pollsterFilter}</span>
          <select
            value={pollster}
            onChange={(event) => setPollster(event.target.value)}
          >
            <option value="">{text.allPollsters}</option>
            {pollsters.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <a className="law-link" href={methodologyUrl}>
          {text.methodology}
        </a>
      </div>
      <ul className="poll-archive-list">
        {visible.map((poll) => (
          <li key={poll.documentId}>
            <details className="poll-archive-entry">
              <summary>
                <span className="poll-archive-name">
                  <strong>{poll.pollster}</strong>
                  <span>{poll.commissioner}</span>
                </span>
                <time dateTime={poll.publishedAt}>
                  {date(poll.publishedAt)}
                </time>
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <div className="poll-archive-body">
                <p className="poll-archive-report">{poll.title}</p>
                <dl className="poll-archive-facts">
                  <div>
                    <dt>{text.partyPollFieldwork}</dt>
                    <dd>
                      <time dateTime={poll.fieldworkStart}>
                        {date(poll.fieldworkStart)}
                      </time>
                      {poll.fieldworkEnd !== poll.fieldworkStart && (
                        <>
                          {" "}
                          –{" "}
                          <time dateTime={poll.fieldworkEnd}>
                            {date(poll.fieldworkEnd)}
                          </time>
                        </>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>{text.sample}</dt>
                    <dd>{integer.format(poll.sampleSize)}</dd>
                  </div>
                  <div>
                    <dt>{text.pollMode}</dt>
                    <dd>{poll.mode}</dd>
                  </div>
                  <div>
                    <dt>{text.partyPollDocument}</dt>
                    <dd>
                      {poll.sourcePublication
                        ? (poll.sourcePublication.depositId ??
                          text.partyPollDirectSource)
                        : poll.documentId}
                    </dd>
                  </div>
                  <div>
                    <dt>{text.pollBallotType}</dt>
                    <dd>
                      {poll.questionType === "party-vote"
                        ? text.pollPartyQuestion
                        : text.pollScenarioQuestion}
                    </dd>
                  </div>
                  {poll.averagePolicy && (
                    <div>
                      <dt>{text.pollArchiveAveragePolicy}</dt>
                      <dd>
                        {text.pollArchiveAverageStatuses[poll.averagePolicy]}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>
                      {poll.nonExpressedBase === "intending-to-vote"
                        ? text.pollUndecidedAmongLikelyVoters
                        : poll.nonExpressedKind === "undecided-and-abstention"
                          ? text.pollUndecidedAndAbstention
                          : text.pollUnexpressed}
                    </dt>
                    <dd>
                      {poll.nonExpressedShare === null
                        ? "—"
                        : percent.format(poll.nonExpressedShare / 100)}
                    </dd>
                  </div>
                </dl>
                <h3>{text.pollPartyResults}</h3>
                <p className="poll-result-base">{text.pollSharesBase}</p>
                <PollResultList
                  results={poll.results.toSorted((a, b) => b.share - a.share)}
                  percent={percent}
                />
                {poll.coalitionBallot && (
                  <>
                    <h3>{text.pollCoalitionResults}</h3>
                    <PollResultList
                      results={poll.coalitionBallot.results}
                      percent={percent}
                    />
                  </>
                )}
                {poll.publicationUrl && (
                  <OutboundLink
                    className="poll-publication law-link"
                    href={poll.publicationUrl}
                  >
                    {text.pollPublication}
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </OutboundLink>
                )}
              </div>
            </details>
          </li>
        ))}
      </ul>
    </Card>
  );
}
