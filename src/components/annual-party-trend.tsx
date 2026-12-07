import { PartySparkline } from "@/components/party-sparkline";
import { formatDate } from "@/lib/date-format";
import type { Messages } from "@/lib/messages";
import { annualPartyPolling } from "@/lib/party-polling";

export function AnnualPartyTrend({
  partyId,
  text,
  fillId,
  annual = annualPartyPolling,
}: {
  partyId: string;
  text: Messages;
  fillId: string;
  annual?: Pick<typeof annualPartyPolling, "range" | "timeline">;
}) {
  const { range, timeline } = annual;
  const trend = timeline.flatMap(({ date, shares }) => {
    const share = shares[partyId];
    return share === undefined ? [] : [{ date, share }];
  });
  if (!trend.length) return null;

  const locale = text.snapshotDateFormat;
  const dates = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const axisDate = (date: string) =>
    formatDate(locale, date, { month: "short", year: "2-digit" });

  return (
    <div className="annual-party-trend">
      <div className="annual-party-trend-plot">
        <PartySparkline
          trend={trend}
          text={text}
          wide
          fillId={fillId}
          period={range}
        />
      </div>
      <span
        className="annual-party-trend-period"
        title={dates.formatRange(new Date(range.start), new Date(range.end))}
      >
        <time dateTime={range.start}>{axisDate(range.start)}</time>
        <span aria-hidden="true">–</span>
        <time dateTime={range.end}>{axisDate(range.end)}</time>
      </span>
    </div>
  );
}
