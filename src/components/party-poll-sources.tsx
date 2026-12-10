import { ArrowDownToLine, ArrowRight } from "lucide-react";
import { OutboundLink } from "@/components/outbound-link";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/date-format";
import type { Locale, Messages } from "@/lib/messages";
import { methodologyHref } from "@/lib/methodology";
import { nationalPollingPath, type Survey } from "@/lib/party-polling";
import { sitePolling } from "@/lib/site-polling";

export async function PartyPollSources({
  locale,
  text,
  polls,
}: {
  locale: Locale;
  text: Messages;
  polls: Survey[];
}) {
  const { current: nationalPolling } = await sitePolling();
  const regionalLocale = text.snapshotDateFormat;
  const date = (value: string) =>
    formatDate(regionalLocale, value, { dateStyle: "short" });
  const count = new Intl.NumberFormat(regionalLocale);

  return (
    <Card id="party-polls" aria-labelledby="party-poll-sources-title">
      <div className="card-heading method-heading">
        <div>
          <h2 id="party-poll-sources-title">{text.partyPollSources}</h2>
        </div>
        <a className="quiet-button" href={nationalPollingPath} download>
          <ArrowDownToLine size={16} aria-hidden="true" />{" "}
          {text.downloadPartyPolls}
        </a>
      </div>
      <div
        className="table-scroll polls-table"
        tabIndex={0}
        role="region"
        aria-label={text.partyPollSources}
      >
        <table>
          <thead>
            <tr>
              <th scope="col">{text.pollingSource}</th>
              <th scope="col">{text.partyPollCommissioner}</th>
              <th scope="col">{text.partyPollFieldwork}</th>
              <th scope="col">{text.publishedAt}</th>
              <th scope="col">{text.sample}</th>
              <th scope="col">{text.partyPollDocument}</th>
            </tr>
          </thead>
          <tbody>
            {polls
              .toSorted(
                (a, b) =>
                  b.publishedAt.localeCompare(a.publishedAt) ||
                  a.pollster.localeCompare(b.pollster),
              )
              .map((poll) => (
                <tr key={poll.documentId} title={poll.title}>
                  <th scope="row">
                    {poll.pollster}
                    <small className="block font-normal">
                      {poll.questionType === "party-vote-in-coalition-scenario"
                        ? text.pollScenarioQuestion
                        : text.pollPartyQuestion}
                    </small>
                  </th>
                  <td>
                    {poll.publicationUrl ? (
                      <OutboundLink
                        href={poll.publicationUrl}
                        className="underline"
                      >
                        {poll.commissioner}
                      </OutboundLink>
                    ) : (
                      poll.commissioner
                    )}
                  </td>
                  <td>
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
                  </td>
                  <td>
                    <time dateTime={poll.publishedAt}>
                      {date(poll.publishedAt)}
                    </time>
                  </td>
                  <td>{count.format(poll.sampleSize)}</td>
                  <td>
                    {poll.sourcePublication
                      ? (poll.sourcePublication.depositId ??
                        text.partyPollDirectSource)
                      : poll.documentId}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="section-note flex flex-wrap gap-x-4 gap-y-1">
        <a
          className="inline-flex items-center gap-1.5 font-semibold text-accent underline"
          href={`/${locale}/polls/`}
        >
          {text.openPolls}
          <ArrowRight size={14} aria-hidden="true" />
        </a>
        <OutboundLink className="underline" href={nationalPolling.sourceUrl}>
          {text.partyPollArchive}
        </OutboundLink>
        <a className="law-link" href={methodologyHref(locale, "sources")}>
          {text.methodology}
        </a>
        <a className="underline" href={`/${locale}/credits/`}>
          {text.partyProfileCredits}
        </a>
      </p>
    </Card>
  );
}
