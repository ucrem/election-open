import { formatDate } from "@/lib/date-format";
import type { Messages } from "@/lib/messages";
import type { PollDateRange, PollPoint } from "@/lib/party-polling";

type SparklinePoint = Pick<PollPoint, "date" | "share">;

function sparklineCoordinates(trend: SparklinePoint[], period?: PollDateRange) {
  const first = Date.parse(period?.start ?? trend[0].date);
  const duration =
    Date.parse(period?.end ?? trend[trend.length - 1].date) - first;
  const min = Math.min(...trend.map((point) => point.share));
  const range = Math.max(...trend.map((point) => point.share)) - min;
  return trend.map((point) => ({
    x:
      2 +
      (duration > 0 ? (Date.parse(point.date) - first) / duration : 0) * 116,
    y: range > 0 ? 23 - ((point.share - min) / range) * 19 : 13,
  }));
}

export function PartySparkline({
  trend,
  text,
  wide,
  fillId,
  period,
}: {
  trend: SparklinePoint[];
  text: Messages;
  wide?: boolean;
  fillId?: string;
  period?: PollDateRange;
}) {
  const hasTrend = trend.length > 1;
  const hasData = hasTrend || (period !== undefined && trend.length === 1);
  const coordinates = hasData ? sparklineCoordinates(trend, period) : [];
  const coordinatesText = coordinates
    .map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`)
    .join(" ");
  const first = coordinates[0];
  const last = coordinates[coordinates.length - 1];
  const locale = text.snapshotDateFormat;
  const share = new Intl.NumberFormat(locale, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  return (
    <svg
      viewBox="0 0 120 26"
      preserveAspectRatio={wide ? "none" : undefined}
      className={fillId ? "sparkline sparkline-filled" : "sparkline"}
      role={hasData ? "img" : undefined}
      aria-label={
        hasData
          ? `${text.partyPollTrend} · ${trend.map((point) => `${formatDate(locale, point.date, { day: "numeric", month: "short", year: period ? "numeric" : undefined })}: ${share.format(point.share / 100)}`).join(", ")}`
          : undefined
      }
      aria-hidden={hasData ? undefined : true}
    >
      <path
        d={fillId ? "M2 13H118 M2 23H118" : "M2 23H118"}
        className="sparkline-baseline"
      />
      {fillId && hasTrend && first && last && (
        <>
          <defs>
            <linearGradient
              id={fillId}
              x1="0"
              x2="0"
              y1="0"
              y2="1"
              gradientUnits="objectBoundingBox"
            >
              <stop stopOpacity="0.29" />
              <stop offset="100%" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon
            points={`${first.x},25 ${coordinatesText} ${last.x},25`}
            fill={`url(#${fillId})`}
          />
        </>
      )}
      {hasTrend && <polyline points={coordinatesText} />}
      {fillId && last && (
        <circle
          className="sparkline-last-point"
          cx={last.x}
          cy={last.y}
          r="2.3"
        />
      )}
    </svg>
  );
}
