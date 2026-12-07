"use client";

import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Columns2,
  FileText,
} from "lucide-react";
import { useSyncExternalStore } from "react";
import { OutboundLink } from "@/components/outbound-link";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/date-format";
import { messages, type Locale } from "@/lib/messages";
import {
  programScopes,
  programStatuses,
  programTopics,
  type ProgramRecord,
  type ProgramScope,
  type ProgramStatus,
  type ProgramTopic,
} from "@/lib/program-catalog";
import {
  programCopy,
  programScopeCopy,
  programStatusCopy,
  programTopicsCopy,
} from "@/lib/program-copy";

const pageSize = 10;
const catalogEvent = "electionopen-programs-query";
const dateStyle = { dateStyle: "medium" } as const;
const tones = new Map([
  ["pd", "rose"],
  ["avs", "rose"],
  ["m5s", "gold"],
  ["lega", "blue"],
  ["futuro-nazionale", "blue"],
  ["forza-italia", "blue"],
  ["fratelli-italia", "blue"],
]);

function subscribe(callback: () => void) {
  window.addEventListener("popstate", callback);
  window.addEventListener(catalogEvent, callback);
  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener(catalogEvent, callback);
  };
}

function updateQuery(changes: Record<string, string | undefined>) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(changes)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  window.history.pushState(null, "", url);
  window.dispatchEvent(new Event(catalogEvent));
}

const filterReset = {
  topic: undefined,
  actor: undefined,
  status: undefined,
  record: undefined,
  page: undefined,
};

function Status({ record, locale }: { record: ProgramRecord; locale: Locale }) {
  return (
    <span className="program-status" data-status={record.status}>
      {programStatusCopy[record.status][locale]}
    </span>
  );
}

function RecordDetail({
  record,
  locale,
}: {
  record: ProgramRecord;
  locale: Locale;
}) {
  const copy = programCopy[locale];
  const regional = messages[locale].snapshotDateFormat;
  return (
    <Card
      className="program-detail"
      id="program-selected-record"
      aria-label={copy.record}
      aria-live="polite"
    >
      <div className="program-detail-meta">
        <Status record={record} locale={locale} />
        {record.date && (
          <time dateTime={record.date}>
            {formatDate(regional, record.date, dateStyle)}
          </time>
        )}
      </div>
      <h2>{record.title[locale]}</h2>
      <p className="program-actor-name">{record.actorName}</p>
      <p className="program-summary">{record.summary[locale]}</p>
      {record.electoralLinks?.length ? (
        <ul className="program-affiliations">
          {record.electoralLinks.map((affiliation) => (
            <li key={affiliation.actorName}>
              <strong>{affiliation.actorName}</strong> ·{" "}
              {affiliation.label[locale]}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="program-evidence">
        <h3>{copy.source}</h3>
        <ol
          className={
            record.scope === "government" ? "program-timeline" : undefined
          }
        >
          {record.sources.map((source, index) => (
            <li key={`${source.url}-${index}`}>
              {source.date && (
                <time dateTime={source.date}>
                  {formatDate(regional, source.date, dateStyle)}
                </time>
              )}
              <OutboundLink href={source.url}>
                {source.label}
                {source.locator ? ` · ${source.locator}` : ""}{" "}
                <ArrowUpRight size={14} aria-hidden="true" />
              </OutboundLink>
              {source.detail && <p>{source.detail[locale]}</p>}
            </li>
          ))}
        </ol>
      </div>
      <p className="program-checked">
        {copy.checked}{" "}
        <time dateTime={record.checkedOn}>
          {formatDate(regional, record.checkedOn, dateStyle)}
        </time>
      </p>
    </Card>
  );
}

function compareDefaults(records: ProgramRecord[]) {
  const names = new Map(
    records
      .filter((item) => item.scope === "party")
      .map((record) => [record.actor, record.actorName]),
  );
  const keys = [...names.keys()];
  return {
    names,
    defaults: ["pd", "m5s"]
      .filter((id) => names.has(id))
      .concat(keys.filter((id) => id !== "pd" && id !== "m5s"))
      .slice(0, 2),
  };
}

function ProgramComparison({
  locale,
  records,
  query,
}: {
  locale: Locale;
  records: ProgramRecord[];
  query: URLSearchParams;
}) {
  const copy = programCopy[locale];
  const { names, defaults } = compareDefaults(records);
  const compareTopics = programTopics.filter((topic) =>
    records.some(
      (item) => item.scope === "party" && item.topics.includes(topic),
    ),
  );
  const requestedTopic = query.get("topic") as ProgramTopic | null;
  const topic =
    requestedTopic && compareTopics.includes(requestedTopic)
      ? requestedTopic
      : compareTopics.includes("work")
        ? "work"
        : compareTopics[0];
  const requested = (query.get("compare") ?? "").split(",");
  const parties = [...new Set(requested.filter((id) => names.has(id)))].slice(
    0,
    3,
  );
  for (const id of defaults)
    if (parties.length < 2 && !parties.includes(id)) parties.push(id);
  const changeParty = (index: number, actor: string) => {
    const updated = [...parties];
    if (actor) updated[index] = actor;
    else updated.splice(index, 1);
    updateQuery({ compare: updated.join(",") });
  };
  const joint = records.filter(
    (item) =>
      item.scope === "coalition" &&
      topic &&
      item.topics.includes(topic) &&
      parties.filter((id) =>
        records.some(
          (party) =>
            party.actor === id &&
            party.partyIds.some((key) => item.partyIds.includes(key)),
        ),
      ).length >= 2,
  );

  return (
    <section
      className="program-comparison"
      aria-labelledby="program-compare-heading"
    >
      <div className="program-filters">
        <h2 id="program-compare-heading">{copy.comparisonTitle}</h2>
        <div className="program-filter-controls">
          <label>
            {copy.topic}
            <select
              aria-label={copy.topic}
              value={topic ?? ""}
              onChange={(event) => updateQuery({ topic: event.target.value })}
            >
              {compareTopics.map((value) => (
                <option key={value} value={value}>
                  {programTopicsCopy[value][locale]}
                </option>
              ))}
            </select>
          </label>
          {parties.length === 2 && names.size > parties.length && (
            <label>
              {locale === "it" ? "Terzo partito" : "Third party"}
              <select
                aria-label={locale === "it" ? "Terzo partito" : "Third party"}
                value=""
                onChange={(event) => changeParty(2, event.target.value)}
              >
                <option value="">{copy.selectActor}</option>
                {[...names]
                  .filter(([id]) => !parties.includes(id))
                  .map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </div>
      </div>
      <div className="program-comparison-grid" data-columns={parties.length}>
        {parties.map((party, index) => {
          const found = records.filter(
            (item) =>
              item.scope === "party" &&
              item.actor === party &&
              topic &&
              item.topics.includes(topic),
          );
          return (
            <Card
              key={index}
              className="program-comparison-card"
              data-tone={tones.get(party)}
            >
              <label className="program-compare-party">
                {locale === "it" ? "Partito" : "Party"} {index + 1}
                <select
                  aria-label={`${locale === "it" ? "Partito" : "Party"} ${index + 1}`}
                  value={party}
                  onChange={(event) => changeParty(index, event.target.value)}
                >
                  {index === 2 && (
                    <option value="">
                      {locale === "it" ? "Rimuovi" : "Remove"}
                    </option>
                  )}
                  {[...names].map(([id, name]) => (
                    <option
                      key={id}
                      value={id}
                      disabled={party !== id && parties.includes(id)}
                    >
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              {found.length ? (
                found.map((record) => (
                  <article key={record.id} className="program-compare-entry">
                    <Status record={record} locale={locale} />
                    <h3>{record.title[locale]}</h3>
                    <p>{record.summary[locale]}</p>
                    <OutboundLink href={record.sources[0].url}>
                      {record.sources[0].label}{" "}
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </OutboundLink>
                  </article>
                ))
              ) : (
                <p className="program-empty">{copy.noEvidence}</p>
              )}
            </Card>
          );
        })}
      </div>
      {joint.length > 0 && (
        <div className="program-joint">
          <h3>{copy.related}</h3>
          <ul>
            {joint.map((item) => (
              <li key={item.id}>
                <OutboundLink href={item.sources[0].url}>
                  {item.title[locale]}{" "}
                  <ArrowUpRight size={14} aria-hidden="true" />
                </OutboundLink>
                <Status record={item} locale={locale} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function ProgramExplorer({
  locale,
  records,
}: {
  locale: Locale;
  records: ProgramRecord[];
}) {
  const copy = programCopy[locale];
  const search = useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  );
  const query = new URLSearchParams(search);
  const view = query.get("view");
  const party = query.get("party");
  const byParty = party
    ? records.filter((item) => item.partyIds.includes(party))
    : records;
  const available = programScopes.filter((value) =>
    byParty.some((item) => item.scope === value),
  );
  const scope = programScopes.includes(view as ProgramScope)
    ? (view as ProgramScope)
    : (available[0] ?? "party");
  const compare = view === "compare";
  const scoped = byParty.filter((item) => item.scope === scope);
  const topics = programTopics.filter((value) =>
    scoped.some((item) => item.topics.includes(value)),
  );
  const topic = topics.includes(query.get("topic") as ProgramTopic)
    ? query.get("topic")
    : null;
  const actors = new Map(scoped.map((item) => [item.actor, item.actorName]));
  const statuses = programStatuses.filter((value) =>
    scoped.some((item) => item.status === value),
  );
  const requestStatus = query.get("status") as ProgramStatus | null;
  const status =
    requestStatus && statuses.includes(requestStatus) ? requestStatus : null;
  const requestedActor = query.get("actor");
  const actor =
    requestedActor && actors.has(requestedActor) ? requestedActor : null;
  const filtered = scoped
    .filter(
      (item) =>
        (!actor || item.actor === actor) &&
        (!status || item.status === status) &&
        (!topic || item.topics.includes(topic as ProgramTopic)),
    )
    .sort((a, b) =>
      scope === "archive"
        ? a.actorName.localeCompare(b.actorName, locale)
        : (b.date ?? "").localeCompare(a.date ?? "") ||
          a.title[locale].localeCompare(b.title[locale], locale),
    );
  const maxPage = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.max(
    1,
    Math.min(maxPage, Number.parseInt(query.get("page") ?? "1", 10) || 1),
  );
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const selection =
    filtered.find((item) => item.id === query.get("record")) ?? visible[0];

  return (
    <section className="program-explorer" aria-label={copy.overview}>
      <div className="program-navigation">
        <div className="program-tabs" aria-label={copy.overview} role="group">
          {programScopes.map((value) => (
            <button
              type="button"
              key={value}
              aria-pressed={!compare && value === scope}
              onClick={() => updateQuery({ ...filterReset, view: value })}
            >
              {programScopeCopy[value][locale]}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={compare}
            onClick={() => updateQuery({ ...filterReset, view: "compare" })}
          >
            <Columns2 size={15} aria-hidden="true" /> {copy.comparison}
          </button>
        </div>
        {party && (
          <button
            className="quiet-button"
            type="button"
            onClick={() => updateQuery({ ...filterReset, party: undefined })}
          >
            {copy.showAll}
          </button>
        )}
      </div>
      {compare ? (
        <ProgramComparison locale={locale} records={records} query={query} />
      ) : (
        <>
          {scope === "coalition" && (
            <p className="program-note">{copy.coalitionNotice}</p>
          )}
          <div className="program-filters">
            <h2>
              {party
                ? copy.registryFilter
                : scope === "archive"
                  ? copy.archive
                  : scope === "government"
                    ? copy.legislature
                    : copy.next}
            </h2>
            <div className="program-filter-controls">
              {topics.length > 0 && (
                <label>
                  {copy.topic}
                  <select
                    aria-label={copy.topic}
                    value={topic ?? ""}
                    onChange={(event) =>
                      updateQuery({
                        topic: event.target.value,
                        page: undefined,
                        record: undefined,
                      })
                    }
                  >
                    <option value="">{copy.allTopics}</option>
                    {topics.map((value) => (
                      <option key={value} value={value}>
                        {programTopicsCopy[value][locale]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {actors.size > 1 && (
                <label>
                  {copy.actor}
                  <select
                    aria-label={copy.actor}
                    value={actor ?? ""}
                    onChange={(event) =>
                      updateQuery({
                        actor: event.target.value,
                        page: undefined,
                        record: undefined,
                      })
                    }
                  >
                    <option value="">{copy.allActors}</option>
                    {[...actors]
                      .sort((a, b) => a[1].localeCompare(b[1], locale))
                      .map(([id, name]) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              {statuses.length > 1 && (
                <label>
                  {locale === "it" ? "Stato" : "Status"}
                  <select
                    aria-label={locale === "it" ? "Stato" : "Status"}
                    value={status ?? ""}
                    onChange={(event) =>
                      updateQuery({
                        status: event.target.value,
                        page: undefined,
                        record: undefined,
                      })
                    }
                  >
                    <option value="">
                      {locale === "it" ? "Tutti gli stati" : "All statuses"}
                    </option>
                    {statuses.map((value) => (
                      <option key={value} value={value}>
                        {programStatusCopy[value][locale]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </div>
          <div className="program-split">
            <Card className="program-list" aria-label={copy.document}>
              <div className="program-list-heading">
                <span>{copy.document}</span>
                <span aria-live="polite">
                  {filtered.length} {copy.count}
                </span>
              </div>
              {visible.length ? (
                visible.map((item) => (
                  <button
                    className="program-row"
                    type="button"
                    key={item.id}
                    aria-pressed={selection?.id === item.id}
                    onClick={() => {
                      updateQuery({ record: item.id });
                      if (window.matchMedia("(max-width: 760px)").matches) {
                        document
                          .getElementById("program-selected-record")
                          ?.scrollIntoView({ block: "nearest" });
                      }
                    }}
                  >
                    <span
                      className="program-mark"
                      data-tone={tones.get(item.actor)}
                    >
                      <FileText size={17} aria-hidden="true" />
                    </span>
                    <span>
                      <strong>
                        {item.scope === "archive" && item.status === "deposited"
                          ? item.actorName
                          : item.title[locale]}
                      </strong>
                      <small>
                        {item.scope === "archive" && item.status === "deposited"
                          ? programStatusCopy[item.status][locale]
                          : `${item.actorName} · ${programStatusCopy[item.status][locale]}`}
                      </small>
                    </span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                ))
              ) : (
                <p className="program-empty">{copy.empty}</p>
              )}
              {maxPage > 1 && (
                <div className="program-pagination">
                  <button
                    type="button"
                    disabled={page === 1}
                    onClick={() =>
                      updateQuery({ page: String(page - 1), record: undefined })
                    }
                  >
                    <ArrowLeft size={15} aria-hidden="true" /> {copy.previous}
                  </button>
                  <span>
                    {page} / {maxPage}
                  </span>
                  <button
                    type="button"
                    disabled={page === maxPage}
                    onClick={() =>
                      updateQuery({ page: String(page + 1), record: undefined })
                    }
                  >
                    {copy.following} <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>
              )}
            </Card>
            {selection && <RecordDetail record={selection} locale={locale} />}
          </div>
        </>
      )}
    </section>
  );
}
