"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import type { Dataset } from "@/lib/dataset";
import { formatDate } from "@/lib/date-format";
import type { Messages } from "@/lib/messages";

const TrendChart = dynamic(() => import("./trend-chart"), {
  ssr: false,
  loading: () => <div className="trend-chart" aria-hidden="true" />,
});

export function Trend({
  points,
  names,
  colors,
  methodologyUrl,
  text,
}: {
  points: Dataset["series"];
  names: string[];
  colors: string[];
  methodologyUrl: string;
  text: Messages;
}) {
  const [recent, setRecent] = useState(false);
  const latest = points[points.length - 1];
  const cutoff = new Date(latest.date);
  cutoff.setUTCDate(cutoff.getUTCDate() - 29);
  const visible = recent
    ? points.filter((point) => new Date(point.date) >= cutoff)
    : points;
  const locale = text.snapshotDateFormat;
  const formatShare = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 1,
  });

  return (
    <Card aria-labelledby="trend-title" className="trend-card">
      <div className="card-heading">
        <div>
          <span className="demo-chip" title={text.demoNotice}>
            <span aria-hidden="true" />
            {text.example}
          </span>
          <h2 id="trend-title">{text.trend}</h2>
          <p>
            {text.trendDescription}{" "}
            <a className="law-link" href={methodologyUrl}>
              {text.methodology}
            </a>
          </p>
        </div>
        <div className="range-control" role="group" aria-label={text.timeRange}>
          <button
            type="button"
            aria-pressed={recent}
            onClick={() => setRecent(true)}
          >
            {text.last30}
          </button>
          <button
            type="button"
            aria-pressed={!recent}
            onClick={() => setRecent(false)}
          >
            {text.allTime}
          </button>
        </div>
      </div>
      <TrendChart
        points={visible}
        names={names}
        colors={colors}
        locale={locale}
      />
      <ul className="legend" aria-label={text.voteShare}>
        {names.map((name, index) => (
          <li key={name}>
            <span
              className="list-dot"
              style={{ backgroundColor: colors[index] }}
            />
            {name}
          </li>
        ))}
      </ul>
      <details className="chart-data">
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
                {names.map((name) => (
                  <th scope="col" key={name}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((point) => (
                <tr key={point.date}>
                  <th scope="row">
                    {formatDate(locale, point.date, { dateStyle: "medium" })}
                  </th>
                  {point.shares.map((share, index) => (
                    <td key={names[index]}>{formatShare.format(share)}%</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Card>
  );
}
