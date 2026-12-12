"use client";

import {
  Archive,
  ArrowUpRight,
  BriefcaseBusiness,
  Construction,
  ContactRound,
  ChevronDown,
  ChevronRight,
  Columns2,
  FileText,
  Globe2,
  GraduationCap,
  HandHeart,
  HeartPulse,
  House,
  Landmark,
  Leaf,
  SlidersHorizontal,
  Shield,
  TrainFront,
  UsersRound,
  Vote,
  Wallet,
  X,
} from "lucide-react";
import Image from "next/image";
import {
  useEffect,
  useRef,
  useSyncExternalStore,
  type MouseEvent,
} from "react";
import { OutboundLink } from "@/components/outbound-link";
import { ProgramVotes, programVotesCopy } from "@/components/program-votes";
import { formatDate } from "@/lib/date-format";
import { messages, type Locale } from "@/lib/messages";
import {
  macroareaLabel,
  politicalMacroareaIds,
  type PoliticalMacroarea,
} from "@/lib/political-macroareas";
import {
  governmentProgress,
  programActorKey,
  programScopes,
  programStatuses,
  programTopics,
  type ProgramScope,
  type ProgramTopic,
} from "@/lib/program-catalog";
import {
  economyTopicCopy,
  governmentChapters,
  governmentColumnCopy,
  governmentCopy,
  governmentProgressCopy,
  programCopy,
  programScopeCopy,
  programScopeDescription,
  programStatusCopy,
  programTopicsCopy,
} from "@/lib/program-copy";
import {
  programDocumentStatusCopy,
  type PublicProgramRecord as ProgramRecord,
} from "@/lib/program-document-status";
import { programVoteMeasures } from "@/lib/program-votes";

const catalogEvent = "electionopen-programs-query";
const initialCount = 3;
const tabViews = ["party", "coalition", "government", "votes"] as const;
const scopeIcons = {
  party: FileText,
  coalition: UsersRound,
  government: Landmark,
  archive: Archive,
  votes: Vote,
};
const featuredTopics = [
  { id: "health", icon: HeartPulse },
  { id: "school", icon: GraduationCap },
  { id: "economy", icon: Wallet },
  { id: "work", icon: BriefcaseBusiness },
  { id: "transport", icon: TrainFront },
  { id: "infrastructure", icon: Construction },
  { id: "energy", icon: Leaf },
  { id: "housing", icon: House },
  { id: "welfare", icon: HandHeart },
  { id: "security", icon: Shield },
  { id: "migration", icon: ContactRound },
  { id: "institutions", icon: Landmark },
  { id: "foreign", icon: Globe2 },
] as const;

type TopicFilter = ProgramTopic | "economy";

export type ProgramSubject = {
  id: string;
  name: string;
  macroarea?: PoliticalMacroarea;
  logo?: string;
  share?: number;
  partyIds: string[];
};

function includesTopic(record: ProgramRecord, topic: TopicFilter | undefined) {
  if (!topic) return true;
  return topic === "economy"
    ? record.topics.some((item) => item === "industry" || item === "tax")
    : record.topics.includes(topic);
}

function topicLabel(topic: TopicFilter, locale: Locale) {
  return topic === "economy"
    ? economyTopicCopy[locale]
    : programTopicsCopy[topic][locale];
}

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
  if (url.search === window.location.search) return;
  window.history.pushState(null, "", url);
  window.dispatchEvent(new Event(catalogEvent));
}

const resetRecord = { record: undefined, expanded: undefined, page: undefined };
const resetFilters = {
  ...resetRecord,
  actor: undefined,
  status: undefined,
  chapter: undefined,
  progress: undefined,
  vote: undefined,
};

function Status({ record, locale }: { record: ProgramRecord; locale: Locale }) {
  const progress = record.commitment?.progress;
  return (
    <span className="program-status" data-status={progress ?? record.status}>
      {progress
        ? governmentProgressCopy[progress][locale]
        : programStatusCopy[record.status][locale]}
    </span>
  );
}

function PartyMark({ logo, scope }: { logo?: string; scope: ProgramScope }) {
  const Icon = scopeIcons[scope];
  return (
    <span className="program-mark" aria-hidden="true">
      {logo ? (
        <Image src={logo} width={34} height={34} alt="" />
      ) : (
        <Icon size={17} />
      )}
    </span>
  );
}

function DocumentReview({
  record,
  locale,
  showDate = false,
}: {
  record: ProgramRecord;
  locale: Locale;
  showDate?: boolean;
}) {
  const { status, date } = record.documentReview;
  const copy = programDocumentStatusCopy[locale];
  return (
    <span className="program-checked-date" data-document-review={status}>
      {copy.heading} · {copy[status]}
      {showDate && date && (
        <>
          {" · "}
          <RecordDate value={date} locale={locale} />
        </>
      )}
    </span>
  );
}

function RecordDate({ value, locale }: { value: string; locale: Locale }) {
  return (
    <time dateTime={value}>
      {formatDate(messages[locale].snapshotDateFormat, value, {
        dateStyle: "medium",
      })}
    </time>
  );
}

function RecordExplanation({
  record,
  locale,
}: {
  record: ProgramRecord;
  locale: Locale;
}) {
  return (
    <div className="program-summary">
      {record.summary[locale].split(/\n\s*\n/u).map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </div>
  );
}

function RecordSources({
  record,
  locale,
}: {
  record: ProgramRecord;
  locale: Locale;
}) {
  const copy = programCopy[locale];
  const timeline =
    record.scope === "government" &&
    !record.commitment &&
    record.sources.some((source) => source.date);
  return (
    <details className="program-evidence">
      <summary>
        {timeline ? copy.timeline : copy.source}{" "}
        <ChevronDown size={14} aria-hidden="true" />
      </summary>
      <ol className={timeline ? "program-timeline" : undefined}>
        {record.sources.map((source, index) => (
          <li key={`${source.url}-${index}`}>
            {source.date && <RecordDate value={source.date} locale={locale} />}
            {source.detail && <p>{source.detail[locale]}</p>}
            <OutboundLink href={source.url}>
              {source.label}
              {source.locator ? ` · ${source.locator}` : ""}{" "}
              <ArrowUpRight size={14} aria-hidden="true" />
            </OutboundLink>
          </li>
        ))}
      </ol>
      {!record.commitment && (
        <p className="program-checked">
          {copy.checked} <RecordDate value={record.checkedOn} locale={locale} />
        </p>
      )}
    </details>
  );
}

function ProgramEntry({
  record,
  locale,
  open,
}: {
  record: ProgramRecord;
  locale: Locale;
  open: boolean;
}) {
  const filed = record.scope === "archive" && record.status === "deposited";
  const toggle = (event: MouseEvent<HTMLElement>) => {
    event.preventDefault();
    updateQuery({ record: open ? undefined : record.id });
  };

  return (
    <details className="program-entry" open={open}>
      <summary className="program-row" onClick={toggle}>
        <PartyMark scope={record.scope} />
        <span className="program-row-title">
          <strong>{filed ? record.actorName : record.title[locale]}</strong>
          <small>{filed ? record.title[locale] : record.actorName}</small>
          <DocumentReview record={record} locale={locale} />
        </span>
        <Status record={record} locale={locale} />
        <ChevronDown
          className="program-row-chevron"
          size={17}
          aria-hidden="true"
        />
      </summary>
      {open && (
        <div className="program-entry-detail">
          <div className="program-detail-heading">
            <h3>{programCopy[locale].explanation}</h3>
            {record.date && <RecordDate value={record.date} locale={locale} />}
          </div>
          <p>
            <DocumentReview record={record} locale={locale} showDate />
          </p>
          <RecordExplanation record={record} locale={locale} />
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
          <RecordSources record={record} locale={locale} />
        </div>
      )}
    </details>
  );
}

function GovernmentProgram({
  records,
  locale,
  query,
}: {
  records: ProgramRecord[];
  locale: Locale;
  query: URLSearchParams;
}) {
  const copy = governmentCopy[locale];
  const requestedChapter = query.get("chapter");
  const chapter =
    governmentChapters.findIndex(
      (_, index) => String(index + 1) === requestedChapter,
    ) + 1;
  const progress = governmentProgress.find(
    (state) => state === query.get("progress"),
  );
  const visible = records
    .flatMap((record) => {
      const { commitment } = record;
      if (!commitment || (chapter && commitment.chapter !== chapter)) return [];
      const column =
        commitment.progress === "not_delivered"
          ? "no_action_found"
          : commitment.progress;
      if (progress && column !== progress) return [];
      return [{ record, commitment, column }];
    })
    .sort((a, b) => a.commitment.chapter - b.commitment.chapter);
  const selectedId = query.get("record");
  const selected = records.find(({ id }) => id === selectedId);

  function renderCards(entries: typeof visible, showTemporary: boolean) {
    return (
      <ul>
        {entries.map(({ record, commitment }) => (
          <li key={record.id}>
            <button
              type="button"
              className="program-government-card"
              aria-haspopup="dialog"
              aria-controls="program-detail-dialog"
              onClick={() => updateQuery({ record: record.id })}
            >
              <strong>{record.title[locale]}</strong>
              <small>
                {governmentChapters[commitment.chapter - 1]?.[locale]}
                {showTemporary &&
                  commitment.temporary &&
                  ` · ${copy.temporary}`}
                <br />
                <DocumentReview record={record} locale={locale} />
              </small>
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      <div className="program-government-intro">
        <p>{copy.basis}</p>
        <ul className="program-government-sources">
          <li>
            <OutboundLink href="https://dait.interno.gov.it/documenti/trasparenza/POLITICHE_20220925/Documenti/68/%2868_progr_2_%29-programma.pdf">
              {copy.agreement} <ArrowUpRight size={14} aria-hidden="true" />
            </OutboundLink>
          </li>
          <li>
            <OutboundLink href="https://documenti.camera.it/leg19/resoconti/assemblea/html/sed0004/stenografico.htm">
              {copy.speech} <ArrowUpRight size={14} aria-hidden="true" />
            </OutboundLink>
          </li>
          <li>
            <OutboundLink href="https://www.programmagoverno.gov.it/it/attuazione-del-programma-di-governo/i-punti-del-programma-di-governo/">
              {copy.official} <ArrowUpRight size={14} aria-hidden="true" />
            </OutboundLink>
          </li>
        </ul>
        <details className="program-methodology">
          <summary>{copy.methodology}</summary>
          <p>{copy.criteria}</p>
        </details>
      </div>
      <div className="program-government-controls">
        <label>
          {copy.chapter}
          <select
            value={chapter || ""}
            onChange={(event) =>
              updateQuery({
                ...resetRecord,
                chapter: event.target.value,
                topic: undefined,
                status: undefined,
              })
            }
          >
            <option value="">{copy.allChapters}</option>
            {governmentChapters.map((item, index) => (
              <option key={index} value={index + 1}>
                {index + 1}. {item[locale]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {programCopy[locale].status}
          <select
            value={progress ?? ""}
            onChange={(event) =>
              updateQuery({ ...resetRecord, progress: event.target.value })
            }
          >
            <option value="">{programCopy[locale].allStatuses}</option>
            {governmentProgress.map((state) => (
              <option key={state} value={state}>
                {governmentColumnCopy[state][locale]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="sr-only" aria-live="polite">
        {visible.length} {programCopy[locale].count}
      </p>
      <div
        className="program-government-board"
        data-filtered={Boolean(progress)}
      >
        {(progress ? [progress] : governmentProgress).map((state) => {
          const entries = visible.filter(({ column }) => column === state);
          const heading = `program-government-${state}`;
          const groups =
            state === "fulfilled"
              ? [
                  {
                    id: "temporary",
                    label: copy.temporary,
                    entries: entries.filter(
                      ({ commitment }) => commitment.temporary,
                    ),
                  },
                  {
                    id: "other",
                    label: copy.otherDelivered,
                    entries: entries.filter(
                      ({ commitment }) => !commitment.temporary,
                    ),
                  },
                ].filter((group) => group.entries.length > 0)
              : [];

          return (
            <section
              key={state}
              className="program-government-lane"
              data-progress={state}
              aria-labelledby={heading}
            >
              <header className="program-government-lane-heading">
                <h3 id={heading}>{governmentColumnCopy[state][locale]}</h3>
                <span>{entries.length}</span>
              </header>
              {groups.length ? (
                <div className="program-government-groups">
                  {groups.map((group) => (
                    <section
                      key={group.id}
                      aria-labelledby={`${heading}-${group.id}`}
                    >
                      <header className="program-government-group-heading">
                        <h4 id={`${heading}-${group.id}`}>{group.label}</h4>
                        <span>{group.entries.length}</span>
                      </header>
                      {renderCards(group.entries, false)}
                    </section>
                  ))}
                </div>
              ) : entries.length ? (
                renderCards(entries, true)
              ) : (
                <p className="program-note">{copy.empty}</p>
              )}
            </section>
          );
        })}
      </div>
      <ProgramDetailDialog record={selected} locale={locale} />
    </>
  );
}

function ProgramDetailDialog({
  record,
  locale,
  logo,
}: {
  record: ProgramRecord | undefined;
  locale: Locale;
  logo?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const copy = programCopy[locale];
  const explanationHeading = record?.discussion
    ? copy.discussionIntro
    : copy.explanation;
  const commitment = record?.commitment;
  const government = governmentCopy[locale];
  const votesCopy = programVotesCopy[locale];
  const measures = programVoteMeasures.filter(
    (measure) => record && measure.commitments.includes(record.id),
  );

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (record && !element.open) element.showModal();
    if (!record && element.open) element.close();
  }, [record]);

  return (
    <dialog
      id="program-detail-dialog"
      className="program-dialog"
      ref={dialog}
      aria-labelledby="program-detail-title"
      onClose={() => {
        if (
          record?.id ===
          new URLSearchParams(window.location.search).get("record")
        ) {
          updateQuery({ record: undefined });
        }
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
    >
      {record && (
        <div className="program-dialog-content" key={record.id}>
          <header className="program-dialog-heading">
            <div className="program-dialog-subject">
              <PartyMark scope={record.scope} logo={logo} />
              <div>
                <p>{record.actorName}</p>
                <h2 id="program-detail-title">{record.title[locale]}</h2>
              </div>
            </div>
            <button
              type="button"
              className="program-dialog-close"
              onClick={() => dialog.current?.close()}
              aria-label={copy.closeProposal}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </header>
          <div className="program-dialog-meta">
            <Status record={record} locale={locale} />
            {record.contest === "it-territorial-policy" && (
              <span>{copy.territorialProposal}</span>
            )}
            {record.date && <RecordDate value={record.date} locale={locale} />}
            {commitment ? (
              <span>
                {governmentChapters[commitment.chapter - 1]?.[locale]}
              </span>
            ) : (
              record.topics.length > 0 && (
                <span>
                  {record.topics
                    .map((topic) => programTopicsCopy[topic][locale])
                    .join(" · ")}
                </span>
              )
            )}
          </div>
          <p>
            <DocumentReview record={record} locale={locale} showDate />
          </p>
          {commitment && (
            <div className="program-pledge">
              <h3>{government.pledge}</h3>
              <p>{commitment.pledge[locale]}</p>
            </div>
          )}
          <div className="program-detail-heading">
            <h3>
              {commitment && commitment.progress !== "no_action_found"
                ? government.assessment
                : explanationHeading}
            </h3>
            {commitment && (
              <span className="program-checked-date">
                {copy.checked}{" "}
                <RecordDate value={record.checkedOn} locale={locale} />
              </span>
            )}
          </div>
          <RecordExplanation record={record} locale={locale} />
          {commitment?.temporary && (
            <div className="program-pledge">
              <h3>{government.renewal}</h3>
              <p>{commitment.temporary[locale]}</p>
            </div>
          )}
          {commitment?.progress === "in_progress" && commitment.remaining && (
            <div className="program-pledge">
              <h3>{government.remaining}</h3>
              <p>{commitment.remaining[locale]}</p>
            </div>
          )}
          {record.discussion && (
            <>
              <section aria-labelledby="program-positions-title">
                <h3 id="program-positions-title">{copy.discussionPositions}</h3>
                <dl className="program-discussion-positions">
                  {record.discussion.positions.map((position) => (
                    <div key={position.proponent}>
                      <dt>{position.proponent}</dt>
                      <dd>
                        <p>{position.proposal[locale]}</p>
                        <OutboundLink href={position.source.url}>
                          {position.source.label}
                          {position.source.locator &&
                            ` · ${position.source.locator}`}
                        </OutboundLink>
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
              <section aria-labelledby="program-outcome-title">
                <h3 id="program-outcome-title">{copy.discussionOutcome}</h3>
                <div className="program-summary">
                  <p>{record.discussion.outcome[locale]}</p>
                </div>
              </section>
            </>
          )}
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
          {measures.map((measure) => (
            <button
              key={measure.id}
              type="button"
              className="program-control program-vote-jump"
              onClick={() =>
                updateQuery({
                  ...resetFilters,
                  view: "votes",
                  topic: undefined,
                  vote: measure.id,
                })
              }
            >
              <Vote size={16} aria-hidden="true" />
              {measure.kind === "parliamentary"
                ? votesCopy.showVote
                : votesCopy.showAct}
              <span className="sr-only"> · {measure.title[locale]}</span>
            </button>
          ))}
          <RecordSources record={record} locale={locale} />
        </div>
      )}
    </dialog>
  );
}

function SubjectProposalList({
  subjects,
  scope,
  records,
  locale,
  linkedParty,
  jointSubjects,
}: {
  subjects: ProgramSubject[];
  scope: "party" | "coalition";
  records: ProgramRecord[];
  locale: Locale;
  linkedParty: string | null;
  jointSubjects: ProgramSubject[];
}) {
  const copy = programCopy[locale];
  const entriesBySubject = new Map<string, ProgramRecord[]>();
  for (const record of records) {
    const key = programActorKey(record);
    const entries = entriesBySubject.get(key) ?? [];
    entries.push(record);
    entriesBySubject.set(key, entries);
  }
  return [...subjects]
    .sort(
      (a, b) =>
        (b.share ?? -1) - (a.share ?? -1) ||
        a.name.localeCompare(b.name, locale),
    )
    .map(({ id, name, logo, partyIds }) => {
      const entries = entriesBySubject.get(id) ?? [];
      const joint = jointSubjects.find((subject) =>
        subject.partyIds.includes(id),
      );
      return (
        <section
          key={id}
          id={`program-subject-${id}`}
          className="program-party"
          data-linked={
            (linkedParty !== null && partyIds.includes(linkedParty)) ||
            undefined
          }
          aria-label={scope === "party" ? name : undefined}
        >
          {scope === "party" && (
            <h4 className="program-party-heading">
              <PartyMark logo={logo} scope={scope} />
              {name}
            </h4>
          )}
          {entries.length > 0 ? (
            <ul className="program-party-proposals">
              {entries.map((record) => (
                <li key={record.id}>
                  <button
                    type="button"
                    className="program-proposal-button"
                    aria-haspopup="dialog"
                    aria-controls="program-detail-dialog"
                    onClick={() => updateQuery({ record: record.id })}
                  >
                    <strong>{record.title[locale]}</strong>
                    <Status record={record} locale={locale} />
                    <ChevronRight
                      className="program-proposal-icon"
                      size={15}
                      aria-hidden="true"
                    />
                  </button>
                </li>
              ))}
            </ul>
          ) : joint ? (
            <p className="program-no-proposals">
              <a href={`#program-subject-${joint.id}`}>
                {copy.jointList} · {joint.name}
              </a>
            </p>
          ) : (
            <p className="program-no-proposals">{copy.noPartyProposals}</p>
          )}
        </section>
      );
    });
}

function ProgramComparison({
  locale,
  records,
  topic,
  query,
  subjects,
}: {
  locale: Locale;
  records: ProgramRecord[];
  topic: TopicFilter | undefined;
  query: URLSearchParams;
  subjects: ProgramSubject[];
}) {
  const copy = programCopy[locale];
  const proposals = records.filter((record) => record.scope === "party");
  const names = new Map(
    proposals.map((record) => [record.actor, record.actorName]),
  );
  const choices = [...names.entries()].sort((a, b) =>
    a[1].localeCompare(b[1], locale),
  );
  const defaults = ["pd", "m5s", ...choices.map(([id]) => id)].filter((id) =>
    names.has(id),
  );
  const requested = (query.get("compare") ?? "")
    .split(",")
    .filter((id) => names.has(id));
  const selected = [...new Set(requested)].slice(0, 3);
  for (const id of defaults) {
    if (selected.length >= 2) break;
    if (!selected.includes(id)) selected.push(id);
  }
  const setParties = (ids: string[]) => updateQuery({ compare: ids.join(",") });
  const partyIds = selected.map(
    (actor) =>
      new Set(
        proposals
          .filter((record) => record.actor === actor)
          .flatMap((record) => record.partyIds),
      ),
  );
  const joint = records.filter(
    (record) =>
      record.scope === "coalition" &&
      includesTopic(record, topic) &&
      partyIds.filter((ids) => record.partyIds.some((id) => ids.has(id)))
        .length >= 2,
  );

  return (
    <>
      <div className="program-compare-controls">
        {selected.map((party, index) => {
          const label = `${locale === "it" ? "Partito" : "Party"} ${String.fromCharCode(65 + index)}`;
          return (
            <label key={index}>
              {label}
              <select
                aria-label={label}
                value={party}
                onChange={(event) => {
                  const next = [...selected];
                  next[index] = event.target.value;
                  setParties(next);
                }}
              >
                {choices.map(([id, name]) => (
                  <option
                    key={id}
                    value={id}
                    disabled={id !== party && selected.includes(id)}
                  >
                    {name}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
        {names.size > 2 && (
          <button
            type="button"
            className="program-control"
            onClick={() => {
              if (selected.length === 3) setParties(selected.slice(0, 2));
              else {
                const next = defaults.find((id) => !selected.includes(id));
                if (next) setParties([...selected, next]);
              }
            }}
          >
            {selected.length === 3 ? copy.removeParty : copy.addParty}
          </button>
        )}
      </div>
      <div className="program-comparison-grid" data-columns={selected.length}>
        {selected.map((actor) => {
          const found = proposals.filter(
            (record) => record.actor === actor && includesTopic(record, topic),
          );
          const sample = proposals.find((record) => record.actor === actor);
          const logo =
            sample &&
            subjects.find((subject) => subject.id === programActorKey(sample))
              ?.logo;
          return (
            <section key={actor} className="program-comparison-card">
              <h3>
                <PartyMark logo={logo} scope="party" /> {names.get(actor)}
              </h3>
              {found.length ? (
                found.map((record) => (
                  <article key={record.id} className="program-compare-entry">
                    <h4>{record.title[locale]}</h4>
                    <Status record={record} locale={locale} />
                    <RecordExplanation record={record} locale={locale} />
                    <RecordSources record={record} locale={locale} />
                  </article>
                ))
              ) : (
                <p className="program-note">{copy.noEvidence}</p>
              )}
            </section>
          );
        })}
      </div>
      {joint.length > 0 && (
        <section
          className="program-joint"
          aria-labelledby="program-joint-heading"
        >
          <h3 id="program-joint-heading">{copy.related}</h3>
          {joint.map((record) => (
            <ProgramEntry
              key={record.id}
              record={record}
              locale={locale}
              open={query.get("record") === record.id}
            />
          ))}
        </section>
      )}
    </>
  );
}

export function ProgramExplorer({
  locale,
  records,
  parties,
  coalitions,
}: {
  locale: Locale;
  records: ProgramRecord[];
  parties: ProgramSubject[];
  coalitions: ProgramSubject[];
}) {
  const copy = programCopy[locale];
  const votesCopy = programVotesCopy[locale];
  const search = useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  );
  const query = new URLSearchParams(search);
  const view = query.get("view");
  const votes = view === "votes";
  const requestedParty = query.get("party");
  const linkedParty =
    view === "archive" || parties.some(({ id }) => id === requestedParty)
      ? requestedParty
      : null;
  const compare = view === "compare";
  const linkedRecords =
    linkedParty && !compare
      ? records.filter((record) => record.partyIds.includes(linkedParty))
      : records;
  const target = records.find((record) => record.id === query.get("record"));
  const scope = votes
    ? "government"
    : compare
      ? "party"
      : (programScopes.find((option) => option === view) ??
        target?.scope ??
        programScopes.find((option) =>
          linkedRecords.some((record) => record.scope === option),
        ) ??
        "party");
  const partyDirectory = scope === "party" && !compare;
  const groupedScope =
    !compare && (scope === "party" || scope === "coalition")
      ? scope
      : undefined;
  const scoped = (
    partyDirectory || scope === "government" ? records : linkedRecords
  ).filter((record) => record.scope === scope);
  useEffect(() => {
    if (linkedParty && partyDirectory && !target) {
      document
        .querySelector('.program-party[data-linked="true"]')
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [linkedParty, partyDirectory, target]);
  const topics = ([...programTopics, "economy"] as const).filter(
    (option) =>
      groupedScope || scoped.some((record) => includesTopic(record, option)),
  );
  const actors = new Map(
    scoped.map((record) => [record.actor, record.actorName]),
  );
  const statuses = programStatuses.filter((option) =>
    scoped.some((record) => record.status === option),
  );
  const actor = query.get("actor");
  const status = statuses.find((option) => option === query.get("status"));
  const requestedTopic = query.get("topic");
  const topic =
    requestedTopic === "all"
      ? undefined
      : (topics.find((option) => option === requestedTopic) ??
        (compare && topics.includes("health") ? "health" : undefined));
  const filtered = scoped
    .filter(
      (record) =>
        (partyDirectory ||
          !actor ||
          !actors.has(actor) ||
          record.actor === actor) &&
        (!status || record.status === status) &&
        includesTopic(record, topic),
    )
    .sort((a, b) =>
      scope === "archive"
        ? a.actorName.localeCompare(b.actorName, locale)
        : (topic && scope === "party"
            ? a.topics.length - b.topics.length
            : 0) ||
          (b.date ?? "").localeCompare(a.date ?? "") ||
          a.title[locale].localeCompare(b.title[locale], locale),
    );
  const visibleKeys = new Set(filtered.map(programActorKey));
  const subjects = (partyDirectory ? parties : coalitions).filter(
    (subject) =>
      (partyDirectory && !topic && !status) || visibleKeys.has(subject.id),
  );
  const groupDefinitions = partyDirectory
    ? politicalMacroareaIds.map((id) => ({
        id,
        label: macroareaLabel(id, locale),
        macroarea: id,
        coalition: undefined,
        members: subjects.filter((subject) => subject.macroarea === id),
      }))
    : subjects.map((subject) => ({
        id: subject.id,
        label:
          subject.id === "centrosinistra"
            ? messages[locale].coalitionSides["centre-left"]
            : subject.id === "centrodestra"
              ? messages[locale].coalitionSides["centre-right"]
              : subject.name,
        macroarea: undefined,
        coalition: subject.id,
        members: [subject],
      }));
  const groups = groupDefinitions
    .filter(
      ({ macroarea, members }) =>
        macroarea !== "unclassified" || members.length > 0,
    )
    .map((group) => {
      const keys = new Set(group.members.map(({ id }) => id));
      return {
        ...group,
        entries: filtered.filter((record) => keys.has(programActorKey(record))),
      };
    });
  const expanded =
    query.get("expanded") === "1" ||
    Number.parseInt(query.get("page") ?? "1", 10) > 1 ||
    filtered.findIndex((record) => record.id === target?.id) >= initialCount;
  const canExpand = !groupedScope && filtered.length > initialCount;
  const renderEntries = (entries: ProgramRecord[]) =>
    (expanded ? entries : entries.slice(0, initialCount)).map((record) => (
      <ProgramEntry
        key={record.id}
        record={record}
        locale={locale}
        open={record.id === target?.id}
      />
    ));
  const selectTopic = (next: string) =>
    updateQuery({ ...resetRecord, topic: next });
  const topicName = topic && topicLabel(topic, locale);
  const titles = {
    party: [copy.partiesTitle, copy.partiesCaption],
    coalition: [copy.coalitionsTitle, copy.coalitionsCaption],
    government: [copy.governmentTitle, copy.governmentCaption],
    archive: [copy.archive, copy.archiveCaption],
    votes: [votesCopy.title, votesCopy.caption],
  };
  const activeTab = votes ? "votes" : scope;
  const [title, caption] = compare
    ? [
        topicName
          ? `${copy.comparisonTitle} · ${topicName}`
          : copy.comparisonTitle,
        copy.comparisonCaption,
      ]
    : groupedScope && topicName
      ? [`${titles[scope][0]} · ${topicName}`, titles[scope][1]]
      : titles[activeTab];
  const hasFilters =
    topics.length > 0 || (!compare && (actors.size > 1 || statuses.length > 1));

  return (
    <section className="program-explorer" aria-label={copy.overview}>
      <nav className="program-tabs" aria-label={copy.overview}>
        {tabViews.map((value) => {
          const Icon = scopeIcons[value];
          const label =
            value === "votes" ? votesCopy.tab : programScopeCopy[value][locale];
          const description =
            value === "votes"
              ? votesCopy.tabDescription
              : programScopeDescription[value][locale];
          return (
            <button
              type="button"
              key={value}
              aria-pressed={value === activeTab}
              aria-label={label}
              onClick={() =>
                updateQuery({ ...resetFilters, view: value, topic: undefined })
              }
            >
              <Icon size={18} aria-hidden="true" />
              <span>
                <strong>{label}</strong>
                <small>{description}</small>
              </span>
            </button>
          );
        })}
      </nav>
      <button
        type="button"
        className="program-control program-archive-access"
        aria-pressed={scope === "archive"}
        onClick={() =>
          updateQuery({ ...resetFilters, view: "archive", topic: undefined })
        }
      >
        <Archive size={16} aria-hidden="true" />
        {programScopeCopy.archive[locale]}
      </button>
      {linkedParty && !compare && !partyDirectory && scope !== "government" && (
        <div className="program-party-filter">
          <h2>{copy.registryFilter}</h2>
          <button
            type="button"
            className="program-control"
            onClick={() =>
              updateQuery({
                ...resetFilters,
                party: undefined,
                view: undefined,
                topic: undefined,
              })
            }
          >
            {copy.showAll}
          </button>
        </div>
      )}
      <section
        className="program-results"
        aria-labelledby="program-results-title"
      >
        {hasFilters && scope !== "government" && (
          <div className="program-filters">
            {topics.length > 0 && (
              <div
                className="program-topics"
                role="group"
                aria-label={copy.topic}
              >
                <button
                  type="button"
                  className="program-control"
                  aria-pressed={!topic}
                  onClick={() => selectTopic("all")}
                >
                  {copy.allTopics}
                </button>
                {featuredTopics
                  .filter(({ id }) => topics.includes(id))
                  .map(({ id, icon: Icon }) => (
                    <button
                      type="button"
                      key={id}
                      className="program-control"
                      aria-pressed={topic === id}
                      onClick={() => selectTopic(id)}
                    >
                      <Icon size={16} aria-hidden="true" />
                      {topicLabel(id, locale)}
                    </button>
                  ))}
              </div>
            )}
            <details className="program-filter-details">
              <summary className="program-control">
                <SlidersHorizontal size={15} aria-hidden="true" />{" "}
                {groupedScope && status
                  ? `${copy.filters} · ${programStatusCopy[status][locale]}`
                  : copy.filters}
              </summary>
              <div className="program-filter-controls">
                {topics.length > 0 && (
                  <label>
                    {copy.topic}
                    <select
                      aria-label={copy.topic}
                      value={topic ?? "all"}
                      onChange={(event) => selectTopic(event.target.value)}
                    >
                      <option value="all">{copy.allTopics}</option>
                      {topics.map((item) => (
                        <option key={item} value={item}>
                          {topicLabel(item, locale)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {!compare && !partyDirectory && actors.size > 1 && (
                  <label>
                    {copy.actor}
                    <select
                      aria-label={copy.actor}
                      value={actor && actors.has(actor) ? actor : ""}
                      onChange={(event) =>
                        updateQuery({
                          ...resetRecord,
                          actor: event.target.value,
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
                {!compare && statuses.length > 1 && (
                  <label>
                    {copy.status}
                    <select
                      aria-label={copy.status}
                      value={status ?? ""}
                      onChange={(event) =>
                        updateQuery({
                          ...resetRecord,
                          status: event.target.value,
                        })
                      }
                    >
                      <option value="">{copy.allStatuses}</option>
                      {statuses.map((item) => (
                        <option key={item} value={item}>
                          {programStatusCopy[item][locale]}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </details>
          </div>
        )}
        <header className="program-results-heading">
          <div>
            <h2 id="program-results-title">{title}</h2>
            <p>{caption}</p>
            {partyDirectory && (
              <p className="program-party-order">{copy.partyOrder}</p>
            )}
          </div>
          {scope === "party" && (
            <button
              type="button"
              className="program-control program-compare-button"
              data-active={compare}
              onClick={() =>
                updateQuery({
                  ...resetFilters,
                  view: compare ? "party" : "compare",
                  topic: compare ? undefined : (topic ?? "health"),
                })
              }
            >
              <Columns2 size={17} aria-hidden="true" />
              {compare ? copy.backToProposals : copy.comparison}
            </button>
          )}
        </header>
        {votes ? (
          <ProgramVotes
            locale={locale}
            measures={programVoteMeasures}
            selected={query.get("vote")}
            selectMeasure={(vote) => updateQuery({ vote })}
          />
        ) : compare ? (
          <ProgramComparison
            locale={locale}
            records={records}
            topic={topic}
            query={query}
            subjects={parties}
          />
        ) : scope === "government" ? (
          <GovernmentProgram records={filtered} locale={locale} query={query} />
        ) : (
          <>
            {scope === "coalition" && (
              <p className="program-coalition-note">{copy.coalitionNotice}</p>
            )}
            <p className="sr-only" aria-live="polite">
              {filtered.length} {copy.count}
            </p>
            {groupedScope ? (
              <div
                className="program-alignment-groups"
                aria-label={
                  partyDirectory
                    ? messages[locale].partyOrientation
                    : programScopeCopy.coalition[locale]
                }
              >
                {groups.map(
                  ({ id, label, macroarea, coalition, members, entries }) => (
                    <section
                      key={id}
                      className="program-alignment-group"
                      data-macroarea={macroarea}
                      data-coalition={coalition}
                      aria-labelledby={`program-alignment-${id}`}
                    >
                      <header className="program-alignment-heading">
                        <h3 id={`program-alignment-${id}`}>{label}</h3>
                        <span>
                          {entries.length}{" "}
                          <span className="sr-only">{copy.count}</span>
                        </span>
                      </header>
                      {members.length ? (
                        <SubjectProposalList
                          scope={groupedScope}
                          subjects={members}
                          records={entries}
                          locale={locale}
                          linkedParty={linkedParty}
                          jointSubjects={
                            partyDirectory
                              ? subjects.filter(
                                  (subject) => subject.partyIds.length > 1,
                                )
                              : []
                          }
                        />
                      ) : (
                        <p className="program-alignment-empty">
                          {topic || status ? copy.empty : copy.emptyAlignment}
                        </p>
                      )}
                    </section>
                  ),
                )}
              </div>
            ) : filtered.length ? (
              renderEntries(filtered)
            ) : (
              <p className="program-empty">{copy.empty}</p>
            )}
            {canExpand && (
              <button
                type="button"
                className="program-control program-more"
                aria-expanded={expanded}
                onClick={() =>
                  updateQuery({
                    expanded: expanded ? undefined : "1",
                    record: undefined,
                    page: undefined,
                  })
                }
              >
                {expanded ? copy.less : `${copy.more} (${filtered.length})`}
              </button>
            )}
          </>
        )}
      </section>
      {groupedScope && (
        <ProgramDetailDialog
          locale={locale}
          record={target?.scope === groupedScope ? target : undefined}
          logo={
            target &&
            parties.find((subject) => subject.id === programActorKey(target))
              ?.logo
          }
        />
      )}
    </section>
  );
}
