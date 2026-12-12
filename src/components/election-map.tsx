"use client";

import { MapPin } from "lucide-react";
import { useId, useMemo, useState, type CSSProperties } from "react";
import { OutboundLink } from "@/components/outbound-link";
import { formatDate } from "@/lib/date-format";
import { geography, geographySource, type MapLevel } from "@/lib/geography";
import type { Locale, Messages } from "@/lib/messages";
import { methodologyHref } from "@/lib/methodology";
import {
  type MunicipalProjection,
  projectionLabel,
  readMunicipalMap,
  readMunicipalVotes,
  type MunicipalArea,
  type MunicipalMapData,
} from "@/lib/municipal-projection-client";
import { fittedMunicipalVotes, projectedResult } from "@/lib/projection-fit";
import {
  macroareaLabel,
  politicalMacroareaIds,
  type PoliticalMacroarea,
} from "@/lib/political-macroareas";
import type { territorialPolling as territorialPollingData } from "@/lib/territorial-polling";

type Level = MapLevel | "municipalities";
type View = "mapProjection" | "mapObserved" | "mapHistorical";
const views: View[] = ["mapProjection", "mapObserved", "mapHistorical"];
const levels: Level[] = ["regions", "provinces", "municipalities"];
const legendOrder = [...politicalMacroareaIds, "unavailable"] as const;
const provinces = new Map(
  geography.provinces.map((area) => [area.id, area.name]),
);

function searchKey(name: string) {
  return name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function ElectionMap({
  locale,
  text,
  basisLabel,
  municipalProjection,
  territorialPolling,
  macroareas,
  historicalCentreListMacroarea,
}: {
  locale: Locale;
  text: Messages;
  basisLabel: string;
  municipalProjection: MunicipalProjection;
  territorialPolling: typeof territorialPollingData;
  macroareas: Readonly<Record<string, PoliticalMacroarea | undefined>>;
  historicalCentreListMacroarea: PoliticalMacroarea;
}) {
  const unavailablePattern = useId();
  const [view, setView] = useState<View>(
    municipalProjection.fit ? "mapProjection" : "mapHistorical",
  );
  const [level, setLevel] = useState<Level>("regions");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [municipalData, setMunicipalData] = useState<MunicipalMapData>();
  const [loadState, setLoadState] = useState<"idle" | "loading" | "error">(
    "idle",
  );
  const observed = view === "mapObserved";
  const projected = view === "mapProjection";
  const format = new Intl.NumberFormat(text.snapshotDateFormat, {
    style: "percent",
    maximumFractionDigits: 1,
  });
  const sizeFormat = new Intl.NumberFormat(text.snapshotDateFormat);
  const fieldworkFormat = new Intl.DateTimeFormat(text.snapshotDateFormat, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const noData = observed ? text.mapNoPoll : text.mapProjectionUnavailable;

  function chooseArea(id: number | null) {
    setSelectedId(id);
    setQuery("");
  }

  async function changeLevel(next: Level) {
    if (level !== next) {
      setLevel(next);
      chooseArea(null);
    }
    if (next !== "municipalities" || municipalData || loadState === "loading") {
      return;
    }
    setLoadState("loading");
    try {
      const [data, baseline] = await Promise.all([
        readMunicipalMap(),
        municipalProjection.fit ? readMunicipalVotes() : undefined,
      ]);
      if (
        data.municipalities?.length !== municipalProjection.municipalityCount ||
        data.modelVersion !== municipalProjection.modelVersion ||
        data.ballotsSha256 !== municipalProjection.ballotsSha256 ||
        data.geographySha256 !== municipalProjection.geographySha256
      ) {
        throw new Error("Incomplete municipal projection");
      }
      if (baseline && municipalProjection.fit) {
        const fit = municipalProjection.fit;
        const { groups } = municipalProjection;
        if (
          baseline.ballotsSha256 !== municipalProjection.ballotsSha256 ||
          baseline.geographySha256 !== municipalProjection.geographySha256 ||
          baseline.modelVersion !== municipalProjection.modelVersion ||
          baseline.unattributedGroups.join() !==
            municipalProjection.unattributedGroups.join() ||
          baseline.groups.join() !== groups.join() ||
          Object.keys(baseline.municipalities).length !==
            municipalProjection.projectedMunicipalityCount
        ) {
          throw new Error("Incompatible municipal vote counts");
        }
        setMunicipalData({
          ...data,
          municipalities: data.municipalities.map((area) => {
            const row = baseline.municipalities[area.id];
            return {
              ...area,
              projected: row?.[0]
                ? projectedResult(
                    groups,
                    fittedMunicipalVotes(row, fit),
                    municipalProjection.unattributedGroups,
                  )
                : undefined,
            };
          }),
        });
      } else {
        setMunicipalData(data);
      }
      setLoadState("idle");
    } catch {
      setLoadState("error");
    }
  }

  const areas = useMemo(() => {
    const boundaries =
      level === "municipalities"
        ? (municipalData?.municipalities ?? [])
        : geography[level];
    return boundaries.map((area) => {
      const poll =
        observed && level !== "municipalities"
          ? territorialPolling[level].get(area.id)
          : undefined;
      const results =
        level === "municipalities"
          ? (area as MunicipalArea)
          : municipalProjection[level][area.id];
      const projection = projected ? results?.projected : undefined;
      const result = projected ? projection : results?.historical;
      const leader = observed ? poll?.leader : result;
      const id = observed ? poll?.leader.partyId : result?.id;
      const name = observed
        ? poll?.leader.name
        : projected && id
          ? projectionLabel(id, text)
          : projected
            ? undefined
            : results?.historical?.name;
      return {
        ...area,
        poll,
        leader:
          leader?.share != null && name
            ? { name, share: leader.share }
            : undefined,
        projection,
        macroarea:
          !observed && !projected && id === "centre-lists"
            ? historicalCentreListMacroarea
            : (id && macroareas[id]) || "unclassified",
      };
    });
  }, [
    historicalCentreListMacroarea,
    level,
    macroareas,
    municipalData,
    municipalProjection,
    observed,
    projected,
    territorialPolling,
    text,
  ]);

  const selected = areas.find((area) => area.id === selectedId);
  const poll = selected?.poll;
  const municipal = level === "municipalities";
  const ready = !municipal || !!municipalData;
  const width = municipal
    ? (municipalData?.width ?? geography.width)
    : geography.width;
  const height = municipal
    ? (municipalData?.height ?? geography.height)
    : geography.height;
  const center = selected && "center" in selected ? selected.center : undefined;
  const focusWidth = 340;
  const viewBox = center
    ? `${center[0] - focusWidth / 2} ${center[1] - focusWidth / 2} ${focusWidth} ${focusWidth}`
    : `0 0 ${width} ${height}`;
  const coverage = ready
    ? areas.filter((area) => (projected ? area.projection : area.leader)).length
    : 0;
  const missingLabel = (area: (typeof areas)[number]) =>
    area.projection ? text.mapLeaderUndetermined : noData;
  const legend = new Set(
    areas.map((area) => (area.leader ? area.macroarea : "unavailable")),
  );
  const search = searchKey(query.trim());
  const matches =
    municipal && search
      ? areas
          .map((area) => ({ area, key: searchKey(area.name) }))
          .filter(({ key }) => key.includes(search))
          .sort(
            (a, b) =>
              Number(b.key === search) - Number(a.key === search) ||
              Number(b.key.startsWith(search)) -
                Number(a.key.startsWith(search)) ||
              a.key.localeCompare(b.key, "it"),
          )
          .slice(0, 8)
          .map(({ area }) => area)
      : [];
  const municipalCoverage = ready
    ? `${sizeFormat.format(coverage)}/${sizeFormat.format(areas.length)} ${text.mapAreasCovered}`
    : "";
  const localDates = observed
    ? areas
        .flatMap(({ poll }) =>
          poll ? [poll.fieldworkStart, poll.fieldworkEnd] : [],
        )
        .sort()
    : [];
  const projectedShares = selected?.projection?.shares
    ?.map((share, index) => ({
      share,
      group: municipalProjection.groups[index],
    }))
    .sort((a, b) => (b.share ?? -1) - (a.share ?? -1));

  return (
    <section className="map-panel" aria-labelledby="map-title">
      <header className="map-header">
        <div>
          <h2 id="map-title">{text.mapTitle}</h2>
          <p>
            {observed
              ? coverage
                ? text.mapDescription
                : text.mapNoCoverage
              : projected
                ? text.mapProjectionDescription
                : text.mapHistoricalDescription}
            {!observed && (
              <>
                {projected ? <> {basisLabel} · </> : " · "}
                <time
                  dateTime={
                    projected
                      ? municipalProjection.asOf
                      : municipalProjection.baselineDate
                  }
                >
                  {formatDate(
                    text.snapshotDateFormat,
                    projected
                      ? municipalProjection.asOf
                      : municipalProjection.baselineDate,
                    { dateStyle: "long" },
                  )}
                </time>
              </>
            )}
            {ready && (!observed || coverage > 0) && ` · ${municipalCoverage}`}
            {localDates.length > 0 && (
              <>
                {" · "}
                {text.localPollVintage}{" "}
                {fieldworkFormat.formatRange(
                  new Date(localDates[0]),
                  new Date(localDates[localDates.length - 1]),
                )}
                {". "}
                {text.localPollComparison}
              </>
            )}
            {" · "}
            <a
              className="law-link"
              href={methodologyHref(
                locale,
                observed
                  ? "map-polls"
                  : projected
                    ? "map-projection"
                    : "map-results",
              )}
            >
              {text.methodology}
            </a>
          </p>
        </div>
        <div className="map-controls">
          <div className="range-control" role="group" aria-label={text.mapView}>
            {views
              .filter(
                (option) =>
                  municipalProjection.fit || option !== "mapProjection",
              )
              .map((option) => (
                <button
                  type="button"
                  key={option}
                  aria-pressed={option === view}
                  onClick={() => {
                    if (option === view) return;
                    setView(option);
                    if (option === "mapObserved" && municipal) {
                      chooseArea(null);
                      setLevel("regions");
                    }
                  }}
                >
                  {text[option]}
                </button>
              ))}
          </div>
          <div
            className="range-control"
            role="group"
            aria-label={text.mapLevel}
          >
            {levels
              .filter((option) => !observed || option !== "municipalities")
              .map((option) => (
                <button
                  type="button"
                  key={option}
                  aria-pressed={option === level}
                  onClick={() => void changeLevel(option)}
                >
                  {text[option]}
                </button>
              ))}
          </div>
        </div>
        <div className="map-key">
          {legend.size > 0 && (
            <>
              <small className="map-credit">{text.mapLegend}</small>
              <ul className="legend map-legend" aria-label={text.mapLegend}>
                {legendOrder
                  .filter((key) => legend.has(key))
                  .map((key) => (
                    <li key={key}>
                      <span
                        className="list-dot map-political-color"
                        data-unavailable={key === "unavailable" || undefined}
                        data-macroarea={key === "unavailable" ? undefined : key}
                        aria-hidden="true"
                      />
                      {key === "unavailable"
                        ? projected &&
                          areas.some((area) => area.projection && !area.leader)
                          ? text.mapProjectionUncolored
                          : noData
                        : macroareaLabel(key, locale)}
                    </li>
                  ))}
              </ul>
            </>
          )}
          <small className="map-credit">
            {projected && (
              <>
                <a href="#party-polls">{text.partyPollSources}</a> ·{" "}
              </>
            )}
            {!observed && (
              <>
                <OutboundLink href={municipalProjection.baselineCatalog}>
                  {text.mapResultsSource}
                </OutboundLink>{" "}
                ·{" "}
              </>
            )}
            <OutboundLink href={geographySource}>
              {text.boundaries}{" "}
              <time dateTime={geography.asOf}>
                {formatDate(text.snapshotDateFormat, geography.asOf, {
                  dateStyle: "medium",
                })}
              </time>
            </OutboundLink>{" "}
            · <OutboundLink href={geography.license}>CC BY 4.0</OutboundLink>
          </small>
        </div>
      </header>
      <div className="map-stage">
        {ready ? (
          <svg
            viewBox={viewBox}
            className={municipal ? "italy-map municipality-map" : "italy-map"}
            data-level={level}
            style={
              {
                "--map-unavailable-fill": `url(#${unavailablePattern})`,
              } as CSSProperties
            }
            role="img"
            aria-label={`${text.country} · ${text[level]}`}
            onClick={(event) => {
              const target = event.target;
              if (target instanceof SVGPathElement && target.dataset.area) {
                chooseArea(Number(target.dataset.area));
              }
            }}
          >
            <defs>
              <pattern
                id={unavailablePattern}
                patternUnits="userSpaceOnUse"
                width="7"
                height="7"
                patternTransform="rotate(45)"
              >
                <rect width="7" height="7" fill="var(--map-unavailable-base)" />
                <line
                  x1="1"
                  x2="1"
                  y2="7"
                  stroke="var(--map-unavailable-stripe)"
                  strokeWidth="2"
                />
              </pattern>
            </defs>
            <g className="map-areas" fillRule="evenodd">
              {areas.map((area) => (
                <path
                  key={area.id}
                  d={area.path}
                  data-area={area.id}
                  data-selected={area.id === selectedId || undefined}
                  className="map-political-color"
                  data-macroarea={area.leader ? area.macroarea : undefined}
                  data-unavailable={!area.leader || undefined}
                >
                  <title>
                    {area.leader
                      ? `${area.name} · ${area.leader.name} · ${format.format(area.leader.share / 100)} · ${macroareaLabel(area.macroarea, locale)}${area.poll ? ` · ${area.poll.fieldworkEnd}` : ""}`
                      : `${area.name} · ${missingLabel(area)}`}
                  </title>
                </path>
              ))}
            </g>
            {level === "provinces" && (
              <g className="region-borders" aria-hidden="true">
                {geography.regions.map(({ id, path }) => (
                  <path key={id} d={path} />
                ))}
              </g>
            )}
            {selected && (
              <path className="selected-border" fill="none" d={selected.path} />
            )}
          </svg>
        ) : (
          <div className="map-loading" role="status">
            {loadState === "error" ? text.mapLoadError : text.mapLoading}
            {loadState === "error" && (
              <button
                type="button"
                className="quiet-button"
                onClick={() => void changeLevel(level)}
              >
                {text.mapRetry}
              </button>
            )}
          </div>
        )}
        {center && (
          <button
            type="button"
            className="quiet-button map-restore"
            onClick={() => chooseArea(null)}
          >
            {text.mapRestore}
          </button>
        )}
      </div>
      <div className="map-footer">
        {ready && (
          <div className="area-control">
            <MapPin size={16} aria-hidden="true" />
            {municipal ? (
              <input
                type="search"
                aria-label={text.mapSearchMunicipality}
                placeholder={text.mapSearchMunicipality}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && matches.length === 1)
                    chooseArea(matches[0].id);
                }}
              />
            ) : (
              <select
                aria-label={text.territory}
                value={selectedId ?? ""}
                onChange={(event) =>
                  chooseArea(
                    event.target.value ? Number(event.target.value) : null,
                  )
                }
              >
                <option value="">{text.wholeCountry}</option>
                {areas
                  .toSorted((a, b) => a.name.localeCompare(b.name, "it"))
                  .map((area) => (
                    <option key={area.id} value={area.id}>
                      {area.name}
                    </option>
                  ))}
              </select>
            )}
          </div>
        )}
        {search && (
          <div className="map-search-results">
            {matches.length ? (
              <ul>
                {matches.map((area) => (
                  <li key={area.id}>
                    <button
                      className="quiet-button"
                      type="button"
                      onClick={() => chooseArea(area.id)}
                    >
                      {area.name}
                      {"provinceId" in area &&
                        ` · ${provinces.get(area.provinceId)}`}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{text.mapNoMunicipality}</p>
            )}
          </div>
        )}
        <div aria-live="polite">
          {selected && (
            <p className="area-result">
              {selected.leader && (
                <span
                  className="list-dot map-political-color"
                  data-macroarea={selected.macroarea}
                />
              )}
              {municipal && `${selected.name} · `}
              {selected.leader
                ? `${selected.leader.name} · ${format.format(selected.leader.share / 100)} · ${macroareaLabel(selected.macroarea, locale)}`
                : missingLabel(selected)}
            </p>
          )}
          {poll && (
            <>
              <p className="map-poll-details">
                {poll.pollster} · {text.partyPollCommissioner}{" "}
                {poll.commissioner} ·{" "}
                {fieldworkFormat.formatRange(
                  new Date(poll.fieldworkStart),
                  new Date(poll.fieldworkEnd),
                )}{" "}
                · {sizeFormat.format(poll.sampleSize)} {text.mapInterviews}
                {poll.scenario === "unified-centrist-list" &&
                  ` · ${text.mapCentristScenario}`}
              </p>
              <p className="map-credit">
                {text.mapPollSources}{" "}
                {poll.sources.map(({ publisher, url }, index) => (
                  <span key={url}>
                    {index > 0 && " · "}
                    <OutboundLink href={url}>{publisher}</OutboundLink>
                  </span>
                ))}
                {poll.archive && (
                  <>
                    {" · "}
                    <OutboundLink href="https://www.sondaggipoliticoelettorali.it/">
                      {text.partyPollDocument} {poll.archive.documentId}
                    </OutboundLink>
                  </>
                )}
              </p>
            </>
          )}
        </div>
        {projectedShares && (
          <details className="map-detail">
            <summary>{text.mapLocalProjection}</summary>
            <dl>
              {projectedShares.map(({ group, share }) => (
                <div key={group}>
                  <dt>{projectionLabel(group, text)}</dt>
                  <dd>
                    {share === null
                      ? text.mapProfileUnavailable
                      : format.format(share / 100)}
                  </dd>
                </div>
              ))}
              <div>
                <dt>{text.mapUnattributedShare}</dt>
                <dd>
                  {format.format(
                    (selected?.projection?.unattributedShare ?? 0) / 100,
                  )}
                </dd>
              </div>
            </dl>
          </details>
        )}
        {projected && (
          <details className="map-detail">
            <summary>{text.mapProjectionMethod}</summary>
            <p>{text.mapProjectionNote}</p>
          </details>
        )}
      </div>
    </section>
  );
}
