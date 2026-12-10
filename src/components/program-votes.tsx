import { ArrowUpRight } from "lucide-react";
import { useEffect, useState } from "react";
import { OutboundLink } from "@/components/outbound-link";
import { formatDate } from "@/lib/date-format";
import type { Locale } from "@/lib/messages";
import programEvidence from "../../public/data/v1/it/program-evidence.json";
import {
  approvedLawIndex,
  parliamentaryVotePath,
  type ApprovedProgramLaw,
  type ParliamentaryVote,
  type ParliamentaryVoteIndex,
  type ProgramVoteMeasure,
} from "@/lib/program-votes";

function voteKey(vote: ParliamentaryVote) {
  return `${vote.chamber}|${vote.date}|${vote.stage}|${vote.act}|${vote.article ?? ""}`;
}

function mergeMeasureVotes(
  measure: Extract<ProgramVoteMeasure, { kind: "parliamentary" }>,
  archive: ParliamentaryVote[] = [],
) {
  const values = new Map(archive.map((vote) => [voteKey(vote), vote]));
  for (const vote of measure.votes) {
    const key = voteKey(vote);
    const verified = values.get(key);
    values.set(
      key,
      verified?.scrutiny === "secret" ? verified : { ...vote, ...verified },
    );
  }
  return [...values.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export const programVotesCopy = {
  it: {
    tab: "Votazioni",
    tabDescription: "Chi ha votato in Parlamento",
    title: "Votazioni in Parlamento",
    caption: "Cerca un provvedimento approvato durante il Governo Meloni.",
    search: "Cerca per titolo o numero",
    searchPlaceholder: "Es. bilancio, 80/2025, A.C. 2355",
    measure: "Provvedimento",
    choose: "Seleziona un provvedimento",
    empty: "Nessun provvedimento corrisponde alla ricerca.",
    results: "provvedimenti trovati",
    coverage:
      "Leggi approvate e pubblicate e atti del Governo presenti nel catalogo dal",
    indexSource: "Indice delle leggi della Camera",
    pendingPublication: "Approvati in attesa di pubblicazione",
    featured: "Provvedimenti con scheda di approfondimento",
    approvedOn: "Approvazione definitiva",
    law: "Legge",
    constitutionalLaw: "Legge costituzionale",
    decree: "D.L.",
    sourceOnly:
      "Per questo provvedimento puoi consultare l’iter parlamentare nella fonte ufficiale.",
    lawSource: "Apri la scheda della Camera",
    parliamentary: "Voti parlamentari",
    executive: "Atti adottati senza voto parlamentare",
    chamber: "Camera",
    senate: "Senato",
    final: "Voto finale",
    showOfHands: "Voto finale per alzata di mano",
    committee: "Voto finale in commissione",
    reading: "Esito della lettura",
    confidence: "Voto di fiducia sull’articolo unico",
    confidenceArticle: "Voto di fiducia sull’articolo",
    session: "Seduta",
    readingNumber: "Lettura",
    secretVote: "Scrutinio segreto",
    raisedHands: "Per alzata di mano",
    objectiveUnverified: "Esito dell’obiettivo da verificare",
    inForce: "Atto in vigore",
    approved: "Approvato",
    unanimous: "Approvato all’unanimità",
    outcomeOnly: "In questa scheda è disponibile l’esito del voto.",
    namesUnavailable: "Nominativi non riportati",
    rejected: "Respinto",
    present: "Presenti",
    voting: "Votanti",
    majority: "Maggioranza",
    for: "Favorevoli",
    against: "Contrari",
    abstained: "Astenuti",
    onDuty: "In missione",
    didNotVote: "Non hanno partecipato",
    group: "Gruppo",
    details: "Voti per gruppo",
    individuals: "Voti per parlamentare",
    partialIndividuals: "Voti per parlamentare · nominativi parziali",
    unknownGroup: "Gruppo non riportato",
    loadingVotes: "Caricamento delle votazioni…",
    voteDataCredit: "Dati aperti di Camera e Senato tramite Hanno votato",
    licenseCamera: "Camera · CC BY-SA 4.0",
    licenseSenate: "Senato · CC BY 3.0",
    totalsOnly: "Solo esito complessivo in questa scheda",
    unreported: "Dato non riportato dalla fonte",
    noVote:
      "Adottato dalla Presidenza del Consiglio, senza un voto parlamentare sul decreto.",
    actSource: "Leggi l’atto in Gazzetta Ufficiale",
    voteSource: "Vedi la fonte ufficiale",
    showVote: "Vedi votazioni",
    showAct: "Vedi come è stato adottato",
    all: "Tutti i provvedimenti",
  },
  en: {
    tab: "Votes",
    tabDescription: "How Parliament voted",
    title: "Parliamentary votes",
    caption: "Find a measure approved during the Meloni government.",
    search: "Search by title or number",
    searchPlaceholder: "E.g. bilancio, 80/2025, A.C. 2355",
    measure: "Measure",
    choose: "Select a measure",
    empty: "No measures match your search.",
    results: "matching measures",
    coverage:
      "Approved and published laws and government acts in the catalog since",
    indexSource: "Chamber of Deputies law index",
    pendingPublication: "Approved measures awaiting publication",
    featured: "Measures with an in-depth entry",
    approvedOn: "Final approval",
    law: "Law",
    constitutionalLaw: "Constitutional law",
    decree: "Decree-law",
    sourceOnly:
      "Consult the official source for this measure’s parliamentary history.",
    lawSource: "Open the Chamber of Deputies entry",
    parliamentary: "Votes in Parliament",
    executive: "Measures adopted without a parliamentary vote",
    chamber: "Chamber of Deputies",
    senate: "Senate",
    final: "Final vote",
    showOfHands: "Final vote by show of hands",
    committee: "Final vote in committee",
    reading: "Outcome of this reading",
    confidence: "Confidence vote on the sole article",
    confidenceArticle: "Confidence vote on Article",
    session: "Sitting",
    readingNumber: "Reading",
    secretVote: "Secret ballot",
    raisedHands: "By show of hands",
    objectiveUnverified: "Objective outcome unverified",
    inForce: "Act in force",
    approved: "Approved",
    unanimous: "Approved unanimously",
    outcomeOnly: "This entry contains the overall outcome.",
    namesUnavailable: "Names not reported",
    rejected: "Rejected",
    present: "Present",
    voting: "Voting",
    majority: "Majority threshold",
    for: "In favour",
    against: "Against",
    abstained: "Abstained",
    onDuty: "On official duty",
    didNotVote: "Did not participate",
    group: "Group",
    details: "Votes by group",
    individuals: "Individual votes",
    partialIndividuals: "Individual votes · partial list of names",
    unknownGroup: "Group not reported",
    loadingVotes: "Loading votes…",
    voteDataCredit: "Chamber of Deputies and Senate open data via Hanno votato",
    licenseCamera: "Chamber · CC BY-SA 4.0",
    licenseSenate: "Senate · CC BY 3.0",
    totalsOnly: "Overall result only in this entry",
    unreported: "Figure not reported by the source",
    noVote:
      "Adopted by the Presidency of the Council of Ministers, without a parliamentary vote on the decree.",
    actSource: "Read the act in the Official Gazette",
    voteSource: "View the official source",
    showVote: "View votes",
    showAct: "View how it was adopted",
    all: "All measures",
  },
} as const;

const voteColumns = ["for", "against", "abstained"] as const;
const attendanceColumns = ["onDuty", "didNotVote"] as const;

function searchTerms(value: string) {
  return (
    value
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(
        /\b(?:[a-z]\s*\.\s*){2,}/g,
        (initials) => `${initials.replace(/[.\s]/g, "")} `,
      )
      .match(/[a-z]+|\d+/g) ?? []
  );
}

function lawReference(law: ApprovedProgramLaw, locale: Locale) {
  const copy = programVotesCopy[locale];
  const number = `${law.constitutional ? copy.constitutionalLaw : copy.law} ${law.number}`;
  return law.decree ? `${number} · ${copy.decree} ${law.decree}` : number;
}

function LawEntry({
  law,
  locale,
  votes,
  people,
  loading,
}: {
  law: ApprovedProgramLaw;
  locale: Locale;
  votes: ParliamentaryVote[];
  people: string[];
  loading: boolean;
}) {
  const copy = programVotesCopy[locale];
  return (
    <article className="program-vote-measure program-law-entry">
      <h3 lang="it">{law.title}</h3>
      <p className="program-vote-meta">{lawReference(law, locale)}</p>
      <p>
        {copy.approvedOn} · <VoteDate date={law.date} locale={locale} />
      </p>
      {votes.length ? (
        <VoteResults votes={votes} locale={locale} people={people} expanded />
      ) : (
        <p
          className="program-vote-coverage"
          role={loading ? "status" : undefined}
        >
          {loading ? copy.loadingVotes : copy.sourceOnly}
        </p>
      )}
      <OutboundLink
        href={new URL(`legge/?id=${law.id}`, approvedLawIndex.source).href}
        className="program-vote-source"
      >
        {copy.lawSource} <ArrowUpRight size={14} aria-hidden="true" />
      </OutboundLink>
    </article>
  );
}

function VoteDate({ date, locale }: { date: string; locale: Locale }) {
  return (
    <time dateTime={date}>
      {formatDate(locale, date, { dateStyle: "medium" })}
    </time>
  );
}

function VoteResult({
  vote,
  locale,
  expanded,
  people,
}: {
  vote: ParliamentaryVote;
  locale: Locale;
  expanded: boolean;
  people: string[];
}) {
  const copy = programVotesCopy[locale];
  const stage =
    vote.stage === "confidence" && vote.article
      ? `${copy.confidenceArticle} ${vote.article}`
      : copy[vote.stage];
  const counts = { ...vote.totals, ...vote.summary };
  const summaryColumns = (
    ["present", "voting", "abstained", "majority", "for", "against"] as const
  ).filter(
    (column) => column in counts || (column === "abstained" && vote.totals),
  );
  const groupColumns = [
    ...voteColumns,
    ...attendanceColumns.filter((column) =>
      vote.groups?.some((group) => group[column] !== undefined),
    ),
  ];
  return (
    <li className="program-vote-result">
      <h5>{copy[vote.chamber]}</h5>
      <p className="program-vote-meta">
        {vote.act} · {stage} · <VoteDate date={vote.date} locale={locale} />
        {vote.reading && ` · ${copy.readingNumber} ${vote.reading}`}
        {vote.session && ` · ${copy.session} ${vote.session}`}
        {vote.scrutiny === "secret" && ` · ${copy.secretVote}`}
        {vote.scrutiny === "showOfHands" && ` · ${copy.raisedHands}`}
      </p>
      <strong className="program-vote-outcome">
        {vote.unanimous ? copy.unanimous : copy[vote.outcome]}
      </strong>
      {summaryColumns.length > 0 && (
        <dl className="program-vote-totals">
          {summaryColumns.map((column) => (
            <div key={column} data-vote={column}>
              <dt>{copy[column]}</dt>
              <dd>
                {counts[column] ?? (
                  <>
                    <span aria-hidden="true">—</span>
                    <span className="sr-only">{copy.unreported}</span>
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {vote.groups ? (
        <details
          className="program-vote-breakdown"
          open={expanded || undefined}
        >
          <summary>{copy.details}</summary>
          <table>
            <caption className="sr-only">
              {copy.details} · {copy[vote.chamber]} · {vote.act}
            </caption>
            <thead>
              <tr>
                <th scope="col">{copy.group}</th>
                {groupColumns.map((column) => (
                  <th scope="col" key={column}>
                    {copy[column]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {vote.groups.map((group) => (
                <tr key={group.name ?? "unknown"}>
                  <th scope="row">{group.name ?? copy.unknownGroup}</th>
                  {groupColumns.map((column) => (
                    <td key={column}>{group[column] ?? "—"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ) : (
        !vote.individualVotes && (
          <p className="program-vote-coverage">
            {vote.totals ? copy.totalsOnly : copy.outcomeOnly}
          </p>
        )
      )}
      {vote.individualVotes && (
        <details className="program-vote-breakdown program-vote-individuals">
          <summary>
            {voteColumns.some(
              (column) =>
                (vote.totals?.[column] ?? 0) >
                (vote.individualVotes?.[column]?.length ?? 0),
            )
              ? copy.partialIndividuals
              : copy.individuals}
          </summary>
          <div className="program-vote-people">
            {voteColumns.map((column) => {
              const voters = vote.individualVotes?.[column];
              const total = vote.totals?.[column];
              return (
                <section key={column}>
                  <h6>
                    {copy[column]}
                    {total !== undefined && ` (${total})`}
                  </h6>
                  {!voters && total !== 0 && <p>{copy.namesUnavailable}</p>}
                  {voters && voters.length > 0 && (
                    <ul>
                      {voters.map((person) => (
                        <li key={person}>{people[person]}</li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </details>
      )}
      <OutboundLink href={vote.source} className="program-vote-source">
        {copy.voteSource} <ArrowUpRight size={14} aria-hidden="true" />
        <span className="sr-only"> · {copy[vote.chamber]}</span>
      </OutboundLink>
    </li>
  );
}

function VoteResults({
  votes,
  locale,
  people,
  expanded,
}: {
  votes: ParliamentaryVote[];
  locale: Locale;
  people: string[];
  expanded: boolean;
}) {
  return (
    <ul className="program-vote-results">
      {votes.map((vote) => (
        <VoteResult
          key={vote.eventId ?? `${voteKey(vote)}:${vote.source}`}
          vote={vote}
          locale={locale}
          people={people}
          expanded={expanded}
        />
      ))}
    </ul>
  );
}

export function ProgramVotes({
  locale,
  measures,
  selected,
  selectMeasure,
}: {
  locale: Locale;
  measures: ProgramVoteMeasure[];
  selected: string | null;
  selectMeasure: (id: string | undefined) => void;
}) {
  const copy = programVotesCopy[locale];
  const [search, setSearch] = useState("");
  const [snapshot, setSnapshot] = useState<
    ParliamentaryVoteIndex | "unavailable" | null
  >(null);
  useEffect(() => {
    const request = new AbortController();
    void fetch(parliamentaryVotePath, { signal: request.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Parliamentary votes unavailable");
        return response.json() as Promise<ParliamentaryVoteIndex>;
      })
      .then((data) => {
        if (!request.signal.aborted) setSnapshot(data);
      })
      .catch(() => {
        if (!request.signal.aborted) setSnapshot("unavailable");
      });
    return () => request.abort();
  }, []);
  const voteIndex = snapshot === "unavailable" ? undefined : snapshot?.records;
  const people = snapshot === "unavailable" ? [] : (snapshot?.people ?? []);
  const keywords = searchTerms(search);
  const detailedLaws = new Set(
    measures.flatMap((measure) =>
      measure.kind === "parliamentary" ? [measure.lawId] : [],
    ),
  );
  const featuredOptions = measures.map((measure) => {
    const law =
      measure.kind === "parliamentary"
        ? approvedLawIndex.laws.find(({ id }) => id === measure.lawId)
        : undefined;
    const references =
      measure.kind === "parliamentary"
        ? measure.votes.map((vote) => vote.act).join(" ")
        : measure.date;
    return {
      id: measure.id,
      label: `${measure.title[locale]} · ${measure.act}`,
      keywords: searchTerms(
        `${measure.title.it} ${measure.title.en} ${measure.act} ${references} ${law?.title ?? ""}`,
      ),
    };
  });
  const indexedLaws = approvedLawIndex.laws.filter(
    ({ id }) => !detailedLaws.has(id),
  );
  const publishedOptions = indexedLaws.map((law) => {
    const reference = lawReference(law, locale);
    const subject = law.decree
      ? law.title.replace(/^conversione in legge.*?recante /iu, "")
      : law.title;
    const title =
      subject.length > 100 ? `${subject.slice(0, 100).trimEnd()}…` : subject;
    return {
      id: `legge-${law.id}`,
      label: `${reference} · ${title}`,
      keywords: searchTerms(
        `${reference} L ${law.number} Legge ${law.number} DL ${law.decree ?? ""} ${law.title} ${law.date}`,
      ),
    };
  });
  const optionGroups = [
    [copy.featured, featuredOptions],
    [copy.indexSource, publishedOptions],
  ] as const;
  const matchingGroups = optionGroups.map(([label, options]) => ({
    label,
    options: options.filter((option) =>
      keywords.every((keyword) =>
        option.keywords.some((term) =>
          /^\d+$/.test(keyword) ? term === keyword : term.includes(keyword),
        ),
      ),
    ),
  }));
  const count = matchingGroups.reduce(
    (total, { options }) => total + options.length,
    0,
  );
  const selection = measures.find(({ id }) => id === selected);
  const selectedLaw = indexedLaws.find(({ id }) => `legge-${id}` === selected);
  const visible = selection
    ? [selection]
    : selectedLaw || keywords.length
      ? []
      : measures;

  function choose(id: string) {
    setSearch("");
    selectMeasure(id || undefined);
  }

  return (
    <div className="program-votes">
      <div className="program-vote-toolbar">
        <div className="program-vote-filters">
          <label>
            {copy.search}
            <input
              type="search"
              placeholder={copy.searchPlaceholder}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                if (selected) selectMeasure(undefined);
              }}
            />
          </label>
          <label>
            {copy.measure}
            <select
              value={selection || selectedLaw ? (selected ?? "") : ""}
              disabled={count === 0}
              onChange={(event) => choose(event.target.value)}
            >
              <option value="">{copy.choose}</option>
              {matchingGroups.map(
                ({ label, options }) =>
                  options.length > 0 && (
                    <optgroup key={label} label={label}>
                      {options.map(({ id, label }) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </optgroup>
                  ),
              )}
            </select>
          </label>
        </div>
        {keywords.length > 0 && (
          <p role="status">
            {count > 0 ? `${count} ${copy.results}` : copy.empty}
          </p>
        )}
        <p>
          {copy.coverage}{" "}
          <VoteDate date={approvedLawIndex.governmentStart} locale={locale} />.{" "}
          <OutboundLink href={approvedLawIndex.source}>
            {copy.indexSource}
          </OutboundLink>{" "}
          ·{" "}
          <OutboundLink href="https://www.parlamento.it/leg/ldl_new/v3/sldlelencoddlappnonpub.htm">
            {copy.pendingPublication}
          </OutboundLink>
        </p>
        {(selection || selectedLaw) && (
          <button
            type="button"
            className="program-control"
            onClick={() => choose("")}
          >
            {copy.all}
          </button>
        )}
      </div>
      {selectedLaw && (
        <LawEntry
          law={selectedLaw}
          locale={locale}
          votes={voteIndex?.[selectedLaw.id] ?? []}
          people={people}
          loading={snapshot === null}
        />
      )}
      {(["parliamentary", "executive"] as const).map((kind) => {
        const entries = visible.filter((measure) => measure.kind === kind);
        if (!entries.length) return null;
        return (
          <section key={kind} aria-labelledby={`program-votes-${kind}`}>
            <h3 id={`program-votes-${kind}`}>{copy[kind]}</h3>
            <ul className="program-vote-measures">
              {entries.map((measure) => (
                <li key={measure.id}>
                  <article className="program-vote-measure">
                    <h4>{measure.title[locale]}</h4>
                    <p className="program-vote-meta">
                      {measure.act}
                      {measure.kind === "executive" && (
                        <>
                          {" "}
                          · <VoteDate date={measure.date} locale={locale} />
                        </>
                      )}
                    </p>
                    {measure.kind === "parliamentary" &&
                      programEvidence.records[
                        "gov-impegno-decreti-sicurezza"
                      ].relatedLawIds.includes(measure.lawId) && (
                        <p>
                          <OutboundLink
                            href={
                              programEvidence.records[
                                "gov-impegno-decreti-sicurezza"
                              ].source
                            }
                          >
                            {copy.inForce}
                          </OutboundLink>
                          {" · "}
                          {copy.objectiveUnverified}
                        </p>
                      )}
                    {measure.kind === "parliamentary" ? (
                      <VoteResults
                        votes={mergeMeasureVotes(
                          measure,
                          voteIndex?.[measure.lawId],
                        )}
                        locale={locale}
                        people={people}
                        expanded={Boolean(selection)}
                      />
                    ) : (
                      <>
                        <p>{copy.noVote}</p>
                        <OutboundLink
                          href={measure.source}
                          className="program-vote-source"
                        >
                          {copy.actSource}{" "}
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </OutboundLink>
                      </>
                    )}
                  </article>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {voteIndex && (
        <p className="program-vote-coverage program-vote-attribution">
          <OutboundLink href="https://www.ilsontvote.org/it/donnees">
            {copy.voteDataCredit}
          </OutboundLink>{" "}
          ·{" "}
          <OutboundLink href="https://creativecommons.org/licenses/by-sa/4.0/">
            {copy.licenseCamera}
          </OutboundLink>{" "}
          ·{" "}
          <OutboundLink href="https://creativecommons.org/licenses/by/3.0/">
            {copy.licenseSenate}
          </OutboundLink>
        </p>
      )}
    </div>
  );
}
