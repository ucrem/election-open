"use client";

import { ScanLine } from "lucide-react";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/date-format";
import type { Messages } from "@/lib/messages";

type PollsterParty = {
  id: string;
  name: string;
  color: string;
  readings: { pollster: string; date: string; share: number }[];
};

export function PollsterComparison({
  parties,
  methodologyUrl,
  text,
}: {
  parties: PollsterParty[];
  methodologyUrl: string;
  text: Messages;
}) {
  const [selectedId, setSelectedId] = useState(parties[0].id);
  const party = parties.find(({ id }) => id === selectedId) ?? parties[0];
  const shares = party.readings.map(({ share }) => share);
  const low = Math.min(...shares);
  const high = Math.max(...shares);
  const start = Math.max(0, Math.floor(low) - 1);
  const end = Math.min(100, Math.ceil(high) + 1);
  const locale = text.snapshotDateFormat;
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat(locale, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  return (
    <Card
      className="polling-panel poll-insight"
      aria-labelledby="pollster-comparison-title"
    >
      <header className="poll-insight-heading">
        <span className="poll-insight-icon">
          <ScanLine size={18} aria-hidden="true" />
        </span>
        <div>
          <h2 id="pollster-comparison-title">{text.pollsterComparisonTitle}</h2>
          <p>{text.pollsterComparisonDescription}</p>
        </div>
        <a className="law-link methodology-card-link" href={methodologyUrl}>
          {text.methodology}
        </a>
      </header>
      <div className="pollster-chart-select">
        <span
          className="list-dot"
          style={{ backgroundColor: party.color }}
          aria-hidden="true"
        />
        <select
          aria-label={text.pollsterComparisonParty}
          value={party.id}
          onChange={(event) => setSelectedId(event.target.value)}
        >
          {parties.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div className="poll-mini-plot">
        <ul className="pollster-chart-list">
          {party.readings.map(({ pollster, date, share }) => (
            <li key={pollster} className="poll-insight-row">
              <div className="pollster-chart-source">
                <span>{pollster}</span>
                <time dateTime={date}>
                  {formatDate(locale, date, { month: "short", day: "numeric" })}
                </time>
              </div>
              <div className="pollster-chart-track" aria-hidden="true">
                <span
                  style={{
                    backgroundColor: party.color,
                    insetInlineStart: `${((share - start) / (end - start)) * 100}%`,
                  }}
                />
              </div>
              <strong>{percent.format(share / 100)}</strong>
            </li>
          ))}
        </ul>
        <div className="poll-insight-row poll-mini-axis" aria-hidden="true">
          <span />
          <div>
            <span>{start}%</span>
            <span>{end}%</span>
          </div>
        </div>
      </div>
      {shares.length > 1 && (
        <p className="poll-insight-note" aria-live="polite">
          {text.pollsterSpread} ·{" "}
          <strong>
            {number.format(high - low)} {text.percentagePoints}
          </strong>
        </p>
      )}
    </Card>
  );
}
