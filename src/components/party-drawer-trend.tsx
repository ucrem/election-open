import {
  useId,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { formatDate } from "@/lib/date-format";
import type { Messages } from "@/lib/messages";
import type { PollPoint } from "@/lib/party-polling";

export function PartyDrawerTrend({
  trend,
  text,
  percent,
}: {
  trend: PollPoint[];
  text: Messages;
  percent: Intl.NumberFormat;
}) {
  const fillId = useId();
  const [selected, setSelected] = useState<number | null>(null);
  const lastIndex = trend.length - 1;
  const index = selected ?? lastIndex;
  const first = trend[0];
  const last = trend[lastIndex];
  const start = Date.parse(first.date);
  const span = Date.parse(last.date) - start;
  const middleDate =
    span >= 7 * 86_400_000
      ? new Date(start + span / 2).toISOString().slice(0, 10)
      : null;
  const shares = trend.map(({ share }) => share);
  const min = Math.min(...shares);
  const max = Math.max(...shares);
  const step =
    [0.5, 1, 2, 5, 10, 20, 25].find((size) => max - min + 1 <= size * 4) ?? 25;
  const bottom = Math.max(
    0,
    Math.min(
      100 - step * 4,
      Math.max(
        Math.floor((min + max) / (2 * step) - 2) * step,
        Math.ceil(max / step) * step - step * 4,
      ),
    ),
  );
  const top = bottom + step * 4;
  const ticks = Array.from({ length: 5 }, (_, i) => top - step * i);
  const points = trend.map(({ date, share }) => ({
    x: ((Date.parse(date) - start) / span) * 100,
    y: ((top - share) / (top - bottom)) * 100,
  }));
  const line = points.map(({ x, y }) => `${x},${y}`).join(" ");
  const point = points[index];
  const axisPercent = new Intl.NumberFormat(text.snapshotDateFormat, {
    style: "percent",
    maximumFractionDigits: 1,
  });
  const dateLabel = (date: string) =>
    formatDate(text.snapshotDateFormat, date, {
      month: "short",
      day: "numeric",
    });
  const active = trend[index];
  const activeShare = percent.format(active.share / 100);

  function choosePoint(event: PointerEvent<HTMLDivElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - left) / width) * 100;
    const nearest = points.reduce(
      (best, point, i) =>
        Math.abs(point.x - x) < Math.abs(points[best].x - x) ? i : best,
      0,
    );
    setSelected(nearest);
  }

  function stepThroughPoints(event: KeyboardEvent<HTMLDivElement>) {
    const destinations: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowDown: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index + 1,
      Home: 0,
      End: lastIndex,
    };
    if (!Object.hasOwn(destinations, event.key)) return;
    event.preventDefault();
    setSelected(Math.max(0, Math.min(lastIndex, destinations[event.key])));
  }

  return (
    <figure className="party-poll-trend">
      <figcaption>{text.partyPollTrend}</figcaption>
      <div className="party-trend-reading">
        <strong>{activeShare}</strong>
        <time dateTime={active.date}>{dateLabel(active.date)}</time>
      </div>
      <div className="party-trend-scale" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick}>{axisPercent.format(tick / 100)}</span>
        ))}
      </div>
      <div className="party-trend-plot">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          role="img"
          aria-label={`${text.partyPollTrend}. ${dateLabel(first.date)} ${percent.format(first.share / 100)}. ${dateLabel(last.date)} ${percent.format(last.share / 100)}.`}
        >
          <defs>
            <linearGradient id={fillId} x2="0%" y2="100%">
              <stop className="party-trend-tint" stopOpacity="0.19" />
              <stop
                className="party-trend-tint"
                offset="100%"
                stopOpacity="0.025"
              />
            </linearGradient>
          </defs>
          <path
            className="party-trend-grid"
            d="M0 0H100 M0 25H100 M0 50H100 M0 75H100 M0 100H100"
          />
          <polygon points={`0,100 ${line} 100,100`} fill={`url(#${fillId})`} />
          <polyline className="party-trend-line" points={line} />
        </svg>
        <div
          className="party-trend-selector"
          role="slider"
          tabIndex={0}
          aria-label={text.partyPollTrend}
          aria-valuemin={1}
          aria-valuemax={trend.length}
          aria-valuenow={index + 1}
          aria-valuetext={`${formatDate(text.snapshotDateFormat, active.date, { dateStyle: "long" })}, ${activeShare}`}
          onKeyDown={stepThroughPoints}
          onPointerDown={choosePoint}
          onPointerMove={(event) => {
            if (event.pointerType === "mouse") choosePoint(event);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") setSelected(null);
          }}
          style={
            {
              "--point-x": `${point.x}%`,
              "--point-y": `${point.y}%`,
            } as CSSProperties
          }
        />
      </div>
      <div className="party-trend-dates">
        <time dateTime={first.date}>{dateLabel(first.date)}</time>
        {middleDate && (
          <time
            className="party-trend-middle-date"
            dateTime={middleDate}
            style={{
              left: `${((Date.parse(middleDate) - start) / span) * 100}%`,
            }}
          >
            {dateLabel(middleDate)}
          </time>
        )}
        <time dateTime={last.date}>{dateLabel(last.date)}</time>
      </div>
    </figure>
  );
}
