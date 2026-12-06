import { ArrowDownUp, ChartColumnIncreasing } from "lucide-react";
import type { CSSProperties } from "react";
import { Card } from "@/components/ui/card";
import type { Messages } from "@/lib/messages";

export function PollChangeChart({
  parties,
  rangeLabel,
  methodologyUrl,
  text,
}: {
  parties: { id: string; name: string; color: string; change: number }[];
  rangeLabel: string;
  methodologyUrl: string;
  text: Messages;
}) {
  const scale = Math.max(
    1,
    Math.ceil(Math.max(...parties.map(({ change }) => Math.abs(change)))),
  );
  const number = new Intl.NumberFormat(text.snapshotDateFormat, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  });

  return (
    <Card
      className="polling-panel poll-insight"
      aria-labelledby="poll-change-title"
    >
      <header className="poll-insight-heading">
        <span className="poll-insight-icon">
          <ArrowDownUp size={18} aria-hidden="true" />
        </span>
        <div>
          <h2 id="poll-change-title">{text.pollChangeTitle}</h2>
          <p>{text.pollChangeDescription}</p>
        </div>
        <a className="law-link methodology-card-link" href={methodologyUrl}>
          {text.methodology}
        </a>
      </header>
      {parties.length ? (
        <div className="poll-mini-plot">
          <ul className="poll-delta-list">
            {parties.map(({ id, name, color, change }) => (
              <li className="poll-insight-row" key={id}>
                <span className="poll-insight-party">
                  <span
                    className="list-dot"
                    style={{ backgroundColor: color }}
                    aria-hidden="true"
                  />
                  {name}
                </span>
                <div className="poll-delta-track" aria-hidden="true">
                  <span
                    style={{
                      backgroundColor: color,
                      insetInlineStart: `${50 + (Math.min(0, change) / scale) * 50}%`,
                      width: `${(Math.abs(change) / scale) * 50}%`,
                    }}
                  />
                </div>
                <strong>
                  {number.format(Number(change.toFixed(1)))}{" "}
                  {text.percentagePoints}
                </strong>
              </li>
            ))}
          </ul>
          <div className="poll-insight-row poll-mini-axis" aria-hidden="true">
            <span />
            <div>
              <span>−{scale}</span>
              <span>0</span>
              <span>+{scale}</span>
            </div>
          </div>
        </div>
      ) : (
        <p className="poll-insight-note">{text.pollChangeUnavailable}</p>
      )}
      <p className="poll-insight-note">{rangeLabel}</p>
    </Card>
  );
}

export function PollCoverageChart({
  months,
  methodologyUrl,
  text,
}: {
  months: { date: string; count: number }[];
  methodologyUrl: string;
  text: Messages;
}) {
  const locale = text.snapshotDateFormat;
  const fullDate = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const shortMonth = new Intl.DateTimeFormat(locale, {
    month: "short",
    timeZone: "UTC",
  });
  const number = new Intl.NumberFormat(locale);
  const scale = Math.max(1, ...months.map(({ count }) => count));
  const total = months.reduce((sum, { count }) => sum + count, 0);

  return (
    <Card
      className="polling-panel poll-insight"
      aria-labelledby="poll-coverage-title"
    >
      <header className="poll-insight-heading">
        <span className="poll-insight-icon">
          <ChartColumnIncreasing size={18} aria-hidden="true" />
        </span>
        <div>
          <h2 id="poll-coverage-title">{text.pollCoverageTitle}</h2>
          <p>{text.pollCoverageDescription}</p>
        </div>
        <span className="poll-coverage-total">
          <strong>{number.format(total)}</strong> {text.pollCoverageTotal}
        </span>
      </header>
      <ul
        className="poll-coverage-bars"
        style={{ "--poll-coverage-columns": months.length } as CSSProperties}
      >
        {months.map(({ date, count }, index) => {
          const month = new Date(date);
          const includeYear = index === 0 || index === months.length - 1;
          return (
            <li key={date} title={fullDate.format(month)}>
              <div className="poll-coverage-bar-space">
                <div
                  className="poll-coverage-bar"
                  style={{ height: `${(count / scale) * 100}%` }}
                >
                  <strong>{number.format(count)}</strong>
                </div>
              </div>
              <time dateTime={date.slice(0, 7)}>
                <span className="sr-only">{fullDate.format(month)}</span>
                <span aria-hidden="true">
                  {shortMonth.format(month)}
                  {includeYear && ` ’${date.slice(2, 4)}`}
                </span>
              </time>
            </li>
          );
        })}
      </ul>
      <a className="law-link methodology-card-link" href={methodologyUrl}>
        {text.methodology}
      </a>
    </Card>
  );
}
