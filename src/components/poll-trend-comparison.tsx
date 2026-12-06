"use client";

import dynamic from "next/dynamic";
import { ChartNoAxesCombined, ListFilter } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/date-format";
import type { Messages } from "@/lib/messages";
import type { PartyPollSnapshot, PollDateRange } from "@/lib/party-polling";

const TrendChart = dynamic(() => import("./trend-chart"), {
  ssr: false,
  loading: () => <div className="trend-chart" aria-hidden="true" />,
});

type ComparisonParty = {
  id: string;
  name: string;
  color: string;
};

type ComparisonPeriod = {
  months: number;
  description: string;
  label: string;
  range: PollDateRange;
};

const defaultPartyIds = ["it-ir-04", "it-ir-29", "it-ir-63"];

export function PollTrendComparison({
  parties,
  timeline,
  periods,
  methodologyUrl,
  text,
}: {
  parties: ComparisonParty[];
  timeline: PartyPollSnapshot[];
  periods: ComparisonPeriod[];
  methodologyUrl: string;
  text: Messages;
}) {
  const defaultParties = parties.filter(({ id }) =>
    defaultPartyIds.includes(id),
  );
  const initialIds = (
    defaultParties.length ? defaultParties : parties.slice(0, 3)
  ).map(({ id }) => id);
  const [selectedIds, setSelectedIds] = useState(initialIds);
  const [period, setPeriod] = useState(periods[periods.length - 1]);
  const selected = parties.filter(({ id }) => selectedIds.includes(id));
  const points = timeline
    .filter(({ date }) => date >= period.range.start)
    .map(({ date, shares }) => ({
      date,
      shares: selected.map(({ id }) => shares[id] ?? null),
    }));
  const locale = text.snapshotDateFormat;
  const percent = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  });
  const delta = new Intl.NumberFormat(locale, {
    signDisplay: "exceptZero",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const hasEstimates = points.some(({ shares }) =>
    shares.some((share) => share !== null),
  );

  return (
    <Card
      className="polling-panel poll-comparison"
      aria-labelledby="poll-comparison-title"
    >
      <header className="poll-comparison-heading">
        <div className="poll-comparison-title">
          <span className="poll-comparison-icon">
            <ChartNoAxesCombined size={21} aria-hidden="true" />
          </span>
          <div>
            <h2 id="poll-comparison-title">{text.pollComparisonTitle}</h2>
            <p aria-live="polite">
              {period.description} · {period.label}
            </p>
          </div>
        </div>
        <div className="poll-comparison-controls">
          <div
            className="poll-range-switch"
            role="group"
            aria-label={text.pollChartPeriod}
          >
            {periods.map((option) => (
              <button
                key={option.months}
                type="button"
                aria-pressed={option.months === period.months}
                onClick={() => setPeriod(option)}
              >
                {option.months} {text.pollMonths}
              </button>
            ))}
          </div>
          <details
            className="poll-party-picker"
            onKeyDown={(event) => {
              if (event.key === "Escape" && event.currentTarget.open) {
                event.currentTarget.open = false;
                event.currentTarget.querySelector("summary")?.focus();
              }
            }}
          >
            <summary aria-label={text.pollComparisonParties}>
              <ListFilter size={15} aria-hidden="true" />
              {text.pollComparisonPicker}
              <span>{selected.length}</span>
            </summary>
            <fieldset className="poll-comparison-selector">
              <legend className="sr-only">{text.pollComparisonParties}</legend>
              <div className="poll-comparison-options">
                {parties.map(({ id, name, color }) => (
                  <label key={id}>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(id)}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setSelectedIds((ids) =>
                          checked
                            ? [...ids, id]
                            : ids.filter((selectedId) => selectedId !== id),
                        );
                      }}
                    />
                    <span
                      className="list-dot"
                      style={{ backgroundColor: color }}
                      aria-hidden="true"
                    />
                    <span>{name}</span>
                  </label>
                ))}
              </div>
              <button
                type="button"
                className="poll-comparison-reset law-link"
                onClick={() => setSelectedIds(initialIds)}
              >
                {text.pollComparisonReset}
              </button>
            </fieldset>
          </details>
        </div>
      </header>
      <div className="poll-comparison-layout">
        {selected.length > 0 && (
          <ul
            className="poll-comparison-metrics"
            aria-label={text.pollComparisonMetrics}
          >
            {selected.map(({ id, name, color }, index) => {
              const first = points.find(({ shares }) => shares[index] !== null);
              const latest = points.findLast(
                ({ shares }) => shares[index] !== null,
              );
              const firstShare = first?.shares[index];
              const latestShare = latest?.shares[index];
              const change =
                firstShare != null && latestShare != null && first !== latest
                  ? delta.format(Number((latestShare - firstShare).toFixed(1)))
                  : undefined;
              return (
                <li
                  key={id}
                  style={{ "--series-color": color } as CSSProperties}
                >
                  <span className="poll-comparison-metric-name">{name}</span>
                  <div className="poll-comparison-metric-numbers">
                    <strong>
                      {latestShare == null
                        ? "—"
                        : percent.format(latestShare / 100)}
                    </strong>
                    {change !== undefined && (
                      <span
                        className="poll-comparison-metric-change"
                        title={text.pollComparisonPeriodChange}
                      >
                        <span className="sr-only">
                          {text.pollComparisonPeriodChange}{" "}
                        </span>
                        {change} {text.percentagePoints}
                      </span>
                    )}
                  </div>
                  {latest && latest.date !== period.range.end && (
                    <time dateTime={latest.date}>
                      {formatDate(locale, latest.date, { dateStyle: "medium" })}
                    </time>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div className="poll-comparison-plot">
          {hasEstimates ? (
            <TrendChart
              points={points}
              names={selected.map(({ name }) => name)}
              colors={selected.map(({ color }) => color)}
              locale={locale}
              range={period.range}
              connectNulls
              variant="comparison"
            />
          ) : (
            <p className="trend-chart poll-comparison-empty" role="status">
              {selected.length
                ? text.pollComparisonNoEstimates
                : text.pollComparisonEmpty}
            </p>
          )}
        </div>
      </div>
      <footer className="poll-comparison-footer">
        {selected.length > 0 && (
          <details className="chart-data poll-comparison-data">
            <summary>{text.dataTable}</summary>
            <div
              className="table-scroll"
              tabIndex={0}
              role="region"
              aria-label={text.dataTable}
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">{text.date}</th>
                    {selected.map(({ id, name }) => (
                      <th key={id} scope="col">
                        {name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {points.map(({ date, shares }) => (
                    <tr key={date}>
                      <th scope="row">
                        <time dateTime={date}>
                          {formatDate(locale, date, { dateStyle: "medium" })}
                        </time>
                      </th>
                      {selected.map(({ id }, index) => {
                        const share = shares[index];
                        return (
                          <td key={id}>
                            {share === null ? "—" : percent.format(share / 100)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
        <a className="poll-comparison-method law-link" href={methodologyUrl}>
          {text.methodology}
        </a>
      </footer>
    </Card>
  );
}
