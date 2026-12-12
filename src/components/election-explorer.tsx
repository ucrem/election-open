"use client";

import { useState, type CSSProperties } from "react";
import {
  ChevronDown,
  Landmark,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { Hemicycle } from "@/components/hemicycle";
import { formatDate } from "@/lib/date-format";
import { italianElectiveSeats as chambers } from "@/lib/italian-electoral-law";
import { allocateSeats } from "@/lib/seats";
import type { Locale, Messages } from "@/lib/messages";
import {
  politicalMacroareas,
  type PoliticalMacroarea,
} from "@/lib/political-macroareas";
import { methodologyHref } from "@/lib/methodology";

type Props = {
  locale: Locale;
  pollDate: string;
  basisLabel: string;
  lists: {
    id: string;
    name: string;
    share: number;
    macroarea: PoliticalMacroarea;
  }[];
  text: Messages;
};

type Chamber = keyof typeof chambers;
const chamberOptions: Chamber[] = ["camera", "senato"];

export function ElectionExplorer({
  locale,
  pollDate,
  basisLabel,
  lists,
  text,
}: Props) {
  const initial = lists.map((list) => list.share);
  const [weights, setWeights] = useState(() => initial.map(String));
  const [chamber, setChamber] = useState<Chamber>("camera");
  const votes = weights.map(Number);
  const totalVotes = votes.reduce((sum, vote) => sum + vote, 0);
  const totalSeats = chambers[chamber];
  const seats = allocateSeats(votes, totalSeats);
  const edited = votes.some((vote, index) => vote !== initial[index]);
  const ranking = lists
    .map((list, index) => ({
      ...list,
      share: totalVotes ? (votes[index] / totalVotes) * 100 : 0,
      seats: seats[index],
    }))
    .sort((a, b) => b.seats - a.seats || b.share - a.share);
  const leader = ranking[0];
  const format = new Intl.NumberFormat(text.snapshotDateFormat, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const majority = Math.floor(totalSeats / 2) + 1;

  return (
    <section
      id="simulator"
      data-seat-model="simplified-national"
      data-projection-as-of={pollDate}
      className="seat-panel"
      aria-labelledby="simulator-title"
    >
      <div className="rail-header seat-header">
        <span className="seat-icon">
          <Landmark size={20} aria-hidden="true" />
        </span>
        <div>
          <h2 id="simulator-title">{text.simulatorTitle}</h2>
          <p className="seat-model">{text.simulatorDescription}</p>
          <p>
            {edited ? (
              text.simulatorCustom
            ) : (
              <a
                className="seat-source"
                href={methodologyHref(locale, "map-projection")}
              >
                {text.simulatorPolling} {basisLabel} ·{" "}
                <time dateTime={pollDate}>
                  {formatDate(text.snapshotDateFormat, pollDate, {
                    dateStyle: "long",
                  })}
                </time>
              </a>
            )}
          </p>
        </div>
      </div>
      <div
        className="range-control chamber-control"
        role="group"
        aria-label={text.chamberChoice}
      >
        {chamberOptions.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === chamber}
            onClick={() => setChamber(option)}
          >
            {text[option]}
          </button>
        ))}
      </div>
      <div className="seat-hero">
        <div>
          <p>{text.leadingList}</p>
          <strong>{totalVotes ? leader.name : "—"}</strong>
        </div>
        <p className="seat-total">
          <strong
            style={
              {
                "--seat-leader-color":
                  politicalMacroareas[leader.macroarea].color,
              } as CSSProperties
            }
          >
            {leader.seats}
          </strong>
          <span> / {totalSeats}</span>
        </p>
      </div>
      <Hemicycle
        total={totalSeats}
        seats={seats}
        colors={lists.map(
          ({ macroarea }) => politicalMacroareas[macroarea].color,
        )}
      />
      <div className="majority">
        <span>{text.majority}</span>
        <strong>{majority}</strong>
      </div>
      <table className="chamber-table">
        <thead>
          <tr>
            <th scope="col">{text.list}</th>
            <th scope="col">{text.seats}</th>
            <th scope="col">{text.voteShare}</th>
          </tr>
        </thead>
        <tbody>
          {ranking.map((list) => (
            <tr key={list.id} data-macroarea={list.macroarea}>
              <th scope="row">
                <span
                  className="list-dot macroarea-dot"
                  data-macroarea={list.macroarea}
                  aria-hidden="true"
                />
                {list.name}
              </th>
              <td>{list.seats}</td>
              <td>{format.format(list.share)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      {totalVotes === 0 && (
        <p role="status" className="seat-note">
          {text.emptyVotes}
        </p>
      )}
      <details className="vote-editor">
        <summary>
          <SlidersHorizontal size={17} aria-hidden="true" />
          {text.editVotes}
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <div className="vote-fields">
          {lists.map((list, index) => (
            <div className="vote-field" key={list.id}>
              <label htmlFor={`vote-${list.id}`}>
                <span
                  className="list-dot macroarea-dot"
                  data-macroarea={list.macroarea}
                  aria-hidden="true"
                />
                {list.name}
              </label>
              <input
                id={`vote-${list.id}`}
                type="number"
                min={0}
                max={100}
                step="any"
                value={weights[index]}
                onChange={(event) => {
                  const next = event.target.value;
                  if (next !== "" && (Number(next) < 0 || Number(next) > 100))
                    return;
                  setWeights((current) =>
                    current.map((value, position) =>
                      position === index ? next : value,
                    ),
                  );
                }}
              />
            </div>
          ))}
          <button
            type="button"
            className="quiet-button"
            onClick={() => setWeights(initial.map(String))}
          >
            <RotateCcw size={15} aria-hidden="true" />
            {text.reset}
          </button>
        </div>
      </details>
      <p className="seat-note">
        {text.simulatorNote}{" "}
        <a
          className="law-link"
          href={methodologyHref(locale, "seat-simulator")}
        >
          {text.methodology}
        </a>
      </p>
    </section>
  );
}
