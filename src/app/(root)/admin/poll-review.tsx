import {
  ArrowDownToLine,
  ArrowUpRight,
  Archive,
  Check,
  ChevronDown,
  FileText,
  X,
} from "lucide-react";
import {
  Fragment,
  useActionState,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { OutboundLink } from "@/components/outbound-link";
import type {
  NationalVoteExtraction,
  PollArchiveRequest,
  PollArchiveResult,
  PollDecision,
  PollDecisionChange,
  PollDocument,
  PollExtractionJob,
  PollKind,
  PollPreparation,
  PollReview,
  ReviewPoll,
  ScenarioExtraction,
} from "@/lib/admin-poll-review";
import type { Survey } from "@/lib/party-polling";
import { ImportPollsButton } from "./import-button";
import { ManualDraftForm } from "./manual-draft-form";
import { PollPreparationForm } from "./poll-preparation-form";

const localDate = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const localTime = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Rome",
});
const percent = new Intl.NumberFormat("it-IT", {
  style: "percent",
  maximumFractionDigits: 2,
});
const oneDecimalPercent = new Intl.NumberFormat("it-IT", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});
const pointChange = new Intl.NumberFormat("it-IT", {
  signDisplay: "exceptZero",
  maximumFractionDigits: 2,
});

function DraftResults({
  poll,
  archive,
  pdf,
}: {
  poll: ReviewPoll;
  archive: Survey[];
  pdf: string;
}) {
  const { transcription } = poll;
  const formatter = transcription ? oneDecimalPercent : percent;
  const nonExpressedLabel =
    transcription?.nonExpressedLabel ??
    (poll.nonExpressedBase === "intending-to-vote"
      ? "Indecisi tra chi andrebbe a votare"
      : "Indecisi, astenuti o senza risposta secondo il quesito");
  const previous = archive
    .filter(
      (record) =>
        record.pollster === poll.pollster &&
        record.commissioner === poll.commissioner &&
        record.questionType === poll.questionType &&
        record.publishedAt < poll.publishedAt,
    )
    .toSorted((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
  const shares = new Map(
    previous?.results.flatMap((result) =>
      result.partyId ? [[result.partyId, result.share]] : [],
    ),
  );

  return (
    <div className="admin-draft-results">
      <p>
        {poll.questionType === "party-vote-in-coalition-scenario"
          ? "Intenzioni di voto in uno scenario di coalizione"
          : "Intenzioni di voto per lista"}
        {` · ${poll.sampleSize.toLocaleString("it-IT")} interviste · ${poll.mode}`}
      </p>
      <p>
        Rilevazione dal {localDate.format(new Date(poll.fieldworkStart))} al{" "}
        {localDate.format(new Date(poll.fieldworkEnd))}.
      </p>
      {transcription && (
        <>
          <p>«{transcription.question}»</p>
          <p>
            Percentuali per lista riportate nel PDF.{" "}
            <a
              className="underline"
              href={`${pdf}?view=1#page=${transcription.page}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Confronta con il PDF originale, pagina {transcription.page}
            </a>
          </p>
        </>
      )}
      {previous && (
        <p>
          Confronto con il deposito {previous.documentId} della stessa serie,
          pubblicato il {localDate.format(new Date(previous.publishedAt))}.
        </p>
      )}
      <table className="admin-draft-table">
        <thead>
          <tr>
            <th scope="col">Lista</th>
            <th scope="col" aria-sort="descending">
              Voto
            </th>
            {previous && <th scope="col">Variazione</th>}
          </tr>
        </thead>
        <tbody>
          {poll.results
            .toSorted((a, b) => b.share - a.share)
            .map((result, index) => {
              const lastShare = result.partyId
                ? shares.get(result.partyId)
                : undefined;
              return (
                <tr key={`${result.label}-${index}`}>
                  <th scope="row">{result.label}</th>
                  <td>{formatter.format(result.share / 100)}</td>
                  {previous && (
                    <td>
                      {lastShare === undefined
                        ? "—"
                        : `${pointChange.format(result.share - lastShare)} p.p.`}
                    </td>
                  )}
                </tr>
              );
            })}
        </tbody>
        {transcription && (
          <tfoot>
            <tr>
              <th scope="row">Totale quote riportate</th>
              <td>
                {formatter.format(
                  poll.results.reduce((sum, { share }) => sum + share, 0) / 100,
                )}
              </td>
              {previous && <td />}
            </tr>
          </tfoot>
        )}
      </table>
      <p>
        {poll.nonExpressedShare === null
          ? "Quota di indecisi e astenuti non riportata nel quesito."
          : `${nonExpressedLabel} · ${formatter.format(poll.nonExpressedShare / 100)}.`}
      </p>
      {poll.coalitionBallot && (
        <>
          <h3>Quesito sul voto per coalizione</h3>
          <table className="admin-draft-table">
            <thead>
              <tr>
                <th scope="col">Lista o coalizione</th>
                <th scope="col">Voto</th>
              </tr>
            </thead>
            <tbody>
              {poll.coalitionBallot.results.map((result) => (
                <tr key={result.id}>
                  <th scope="row">{result.label}</th>
                  <td>{percent.format(result.share / 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

export function ScenarioResults({
  extraction,
  pdf,
}: {
  extraction: ScenarioExtraction;
  pdf: string;
}) {
  return (
    <>
      <p className="admin-review-note">{extraction.question}</p>
      <p className="admin-review-note">{extraction.note}</p>
      {extraction.scenarios.map((scenario) => (
        <section
          key={scenario.title}
          aria-label={scenario.title}
          className="admin-draft-results mt-3"
        >
          <h4 className="font-semibold">{scenario.title}</h4>
          <p>
            <a
              className="underline"
              href={`${pdf}?view=1#page=${scenario.sourcePage}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Confronta con il PDF originale, pagina {scenario.sourcePage}
            </a>
          </p>
          <table className="admin-draft-table">
            <thead>
              <tr>
                <th scope="col">Lista</th>
                <th scope="col" aria-sort="descending">
                  Voto
                </th>
              </tr>
            </thead>
            <tbody>
              {scenario.results
                .toSorted((a, b) => b.share - a.share)
                .map(({ label, share }) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    <td>{oneDecimalPercent.format(share / 100)}</td>
                  </tr>
                ))}
            </tbody>
            <tfoot>
              {scenario.subtotals.map(({ label, share }) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{oneDecimalPercent.format(share / 100)}</td>
                </tr>
              ))}
            </tfoot>
          </table>
          {scenario.nonExpressed && (
            <p>
              {scenario.nonExpressed.label} ·{" "}
              {oneDecimalPercent.format(scenario.nonExpressed.share / 100)}
            </p>
          )}
        </section>
      ))}
    </>
  );
}

function ExtractionDetails({
  extraction,
  archive,
  pdf,
}: {
  extraction: NationalVoteExtraction;
  archive: Survey[];
  pdf: string;
}) {
  if (extraction.status === "scenarios") {
    return (
      <>
        <h3>Scenari di voto</h3>
        <p className="admin-review-note">Gli scenari sono fuori dalle medie.</p>
        <ScenarioResults extraction={extraction} pdf={pdf} />
      </>
    );
  }

  if (extraction.status === "ready") {
    return (
      <>
        <h3>
          {extraction.origin === "pdf"
            ? "Intenzioni di voto estratte automaticamente"
            : "Intenzioni di voto estratte"}
        </h3>
        {extraction.note && (
          <p className="admin-review-note">{extraction.note}</p>
        )}
        {extraction.poll.publicationUrl && (
          <p className="admin-review-note">
            <OutboundLink
              className="underline"
              href={extraction.poll.publicationUrl}
            >
              Pubblicazione originale del sondaggio
            </OutboundLink>
          </p>
        )}
        <DraftResults
          poll={{
            ...extraction.poll,
            transcription: {
              page: extraction.sourcePage,
              question: extraction.question,
              nonExpressedLabel: extraction.nonExpressedLabel,
            },
          }}
          archive={archive}
          pdf={pdf}
        />
      </>
    );
  }

  return (
    <>
      <h3>
        {extraction.status === "duplicate"
          ? "Rilevazione già presente"
          : "Estrazione incompleta"}
      </h3>
      <p className="admin-review-note">{extraction.note}</p>
      <p className="admin-review-note">
        <a
          className="underline"
          href={`${pdf}?view=1${extraction.sourcePage ? `#page=${extraction.sourcePage}` : ""}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {extraction.sourcePage
            ? `Confronta con il PDF originale, pagina ${extraction.sourcePage}`
            : "Apri il PDF originale"}
        </a>
        {extraction.status === "duplicate" && (
          <>
            {" · "}
            <a
              className="underline"
              href={`#deposito-${extraction.duplicateOf}`}
            >
              Vai al deposito {extraction.duplicateOf}
            </a>
          </>
        )}
      </p>
      {extraction.status === "incomplete" && extraction.results.length > 0 && (
        <div className="admin-draft-results">
          <p>«{extraction.question}»</p>
          <table className="admin-draft-table">
            <thead>
              <tr>
                <th scope="col">Lista</th>
                <th scope="col" aria-sort="descending">
                  Voto
                </th>
              </tr>
            </thead>
            <tbody>
              {extraction.results
                .toSorted((a, b) => (b.share ?? -1) - (a.share ?? -1))
                .map(({ label, share }) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    <td>
                      {share === null
                        ? "Non riportato"
                        : oneDecimalPercent.format(share / 100)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function DecisionControls({
  deposit,
  saved,
  decide,
}: {
  deposit: PollReview["deposits"][number];
  saved?: PollDecision;
  decide: (change: PollDecisionChange) => Promise<void>;
}) {
  const [error, submit, pending] = useActionState(
    async (_: string, form: FormData) => {
      const decision = form.get("decision");
      if (decision !== "approved" && decision !== "discarded")
        return "Scegli una decisione.";

      try {
        await decide({
          documentId: deposit.documentId,
          pdfSha256: deposit.pdfSha256,
          decision,
          previousDecidedAt: saved?.decidedAt ?? null,
        });
        return "";
      } catch (failure) {
        return failure instanceof Error &&
          failure.message === "decision_changed"
          ? "La bozza o la decisione è stata aggiornata. Controlla la versione corrente."
          : "Impossibile salvare la decisione. Riprova.";
      }
    },
    "",
  );

  return (
    <form action={submit}>
      <div className="flex flex-wrap items-center gap-2">
        {saved?.decision !== "approved" && (
          <button
            className="admin-secondary"
            name="decision"
            value="approved"
            disabled={pending}
          >
            <Check size={16} aria-hidden="true" /> Valida PDF
          </button>
        )}
        {saved?.decision !== "discarded" && (
          <button
            className="admin-secondary"
            name="decision"
            value="discarded"
            disabled={pending}
          >
            <X size={16} aria-hidden="true" /> Scarta
          </button>
        )}
        {pending && (
          <p className="admin-account-note" role="status">
            Salvataggio in corso…
          </p>
        )}
      </div>
      {error && (
        <p className="admin-review-note" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

const reviewFilters = [
  ["all", "Tutti"],
  ["pending", "Da verificare"],
  ["approved", "Validati"],
  ["discarded", "Scartati"],
] as const;

const verificationLabels = {
  pending: "Da verificare",
  approved: "PDF validato",
  discarded: "Scartato",
};

type ReviewFilter = (typeof reviewFilters)[number][0];

const kindFilters = [
  ["standard", "Standard"],
  ["scenarios", "Solo scenari"],
  ["unclassified", "Da classificare"],
] as const satisfies readonly (readonly [PollKind, string])[];

function subscribeToHash(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

export const averageLabels = {
  eligible: "Idoneo per le medie",
  "requires-review": "Medie · da verificare",
  excluded: "Escluso dalle medie",
};

function ArchivePollButton({
  extraction,
  archivePoll,
  publishOnline,
}: {
  extraction:
    Extract<NationalVoteExtraction, { status: "ready" }> | ScenarioExtraction;
  archivePoll: (request: PollArchiveRequest) => Promise<PollArchiveResult>;
  publishOnline: boolean;
}) {
  const [duplicate, setDuplicate] = useState<number>();
  const automatic = extraction.origin === "pdf";
  const scenarios = extraction.status === "scenarios";
  const [error, submit, pending] = useActionState(async () => {
    try {
      const { documentId, pdfSha256, dataVersion } = extraction;
      const result = await archivePoll({
        documentId,
        pdfSha256,
        dataVersion,
        confirmed: automatic || scenarios,
      });
      if (result.status === "duplicate") {
        setDuplicate(result.duplicateOf);
        return `Duplicato del deposito #${result.duplicateOf}.`;
      }
      if (result.status === "not-ready")
        return "Il deposito è cambiato. Controlla il PDF e la riga aggiornata.";
      if (result.status === "archived" || result.status === "already-archived")
        return "";
    } catch {
      return "Impossibile salvare i dati nello storico. Riprova.";
    }
    return "Impossibile salvare i dati nello storico. Riprova.";
  }, "");

  return (
    <form action={submit}>
      {!duplicate && (
        <button className="admin-secondary" disabled={pending}>
          <Archive size={15} aria-hidden="true" />
          {pending
            ? "Salvataggio in corso…"
            : scenarios
              ? "Aggiungi gli scenari allo storico"
              : automatic
                ? publishOnline
                  ? "Valida i dati e pubblica sul sito"
                  : "Valida i dati e pubblica in locale"
                : publishOnline
                  ? "Pubblica sul sito"
                  : "Pubblica in locale"}
        </button>
      )}
      {error && (
        <p className="admin-review-note" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function ExtractPollButton({
  deposit,
  extractPoll,
}: {
  deposit: PollDocument;
  extractPoll: (request: PollDocument) => Promise<void>;
}) {
  const [error, submit, pending] = useActionState(async () => {
    try {
      await extractPoll({
        documentId: deposit.documentId,
        pdfSha256: deposit.pdfSha256,
      });
      return "";
    } catch {
      return "Estrazione non disponibile. Riprova o trascrivi i dati dal PDF.";
    }
  }, "");
  return (
    <form action={submit} className="mt-2">
      <button className="admin-secondary" disabled={pending}>
        {pending ? "Lettura del PDF…" : "Riprova l’estrazione dal PDF"}
      </button>
      {error && (
        <p className="admin-review-note" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function OfficialPollReview({
  review,
  archive,
  sourceUrl,
  importPolls,
  addDraft,
  decisions,
  extractions,
  extractionJobs,
  archivedDocumentIds,
  archivedScenarioDocumentIds,
  publishOnline,
  decide,
  archivePoll,
  preparePoll,
  extractPoll,
}: {
  review: PollReview | null;
  archive: Survey[];
  sourceUrl: string;
  importPolls: () => Promise<{ notice: string; pollKind?: PollKind }>;
  addDraft: (form: FormData) => Promise<PollKind>;
  decisions: PollDecision[];
  extractions: NationalVoteExtraction[];
  extractionJobs: PollExtractionJob[];
  archivedDocumentIds: number[];
  archivedScenarioDocumentIds: number[];
  publishOnline: boolean;
  decide: (change: PollDecisionChange) => Promise<void>;
  archivePoll: (request: PollArchiveRequest) => Promise<PollArchiveResult>;
  preparePoll: (input: PollPreparation) => Promise<void>;
  extractPoll: (request: PollDocument) => Promise<void>;
}) {
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [selection, setSelection] = useState<{
    kind: PollKind;
    hash: string;
  }>();
  const [expandedDeposit, setExpandedDeposit] = useState<number | null>(null);
  const hash = useSyncExternalStore(
    subscribeToHash,
    () => window.location.hash,
    () => "",
  );
  const results = new Map(review?.polls.map((poll) => [poll.documentId, poll]));
  const prepared = new Map(extractions.map((item) => [item.documentId, item]));
  const jobs = new Map(extractionJobs.map((job) => [job.documentId, job]));
  const archived = new Set(archivedDocumentIds);
  const archivedScenarios = new Set(archivedScenarioDocumentIds);
  const published = new Set(
    archive
      .filter(({ documentId }) => !archived.has(documentId))
      .map(({ documentId }) => documentId),
  );
  const reviewed = new Map(
    decisions.map((decision) => [decision.documentId, decision]),
  );
  const deposits = (review?.deposits ?? []).toSorted((a, b) => {
    const importedA = a.importedAt ? Date.parse(a.importedAt) : 0;
    const importedB = b.importedAt ? Date.parse(b.importedAt) : 0;
    return (
      importedB - importedA ||
      (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "") ||
      b.documentId - a.documentId
    );
  });
  const rows = deposits.map((deposit) => {
    const saved = reviewed.get(deposit.documentId);
    const extraction = prepared.get(deposit.documentId);
    const kind =
      extraction?.status === "scenarios"
        ? "scenarios"
        : (deposit.pollKind ??
          (results.has(deposit.documentId) || extraction?.status === "ready"
            ? "standard"
            : "unclassified"));
    return {
      deposit,
      saved,
      kind,
      verification: saved?.decision ?? ("pending" as const),
    };
  });
  const targetId = /^#deposito-(\d+)$/.exec(hash)?.[1];
  const linkedKind = rows.find(
    ({ deposit }) => String(deposit.documentId) === targetId,
  )?.kind;
  const kind =
    selection?.hash === hash
      ? selection.kind
      : (linkedKind ?? selection?.kind ?? "standard");
  const categoryRows = rows.filter((row) => row.kind === kind);
  const activeFilter =
    linkedKind === kind && selection?.hash !== hash ? "all" : filter;
  const visibleRows =
    activeFilter === "all"
      ? categoryRows
      : categoryRows.filter((row) => row.verification === activeFilter);

  useEffect(() => {
    if (linkedKind === kind && targetId)
      document.getElementById(`deposito-${targetId}`)?.scrollIntoView();
  }, [kind, linkedKind, targetId]);

  return (
    <section
      className="admin-catalog admin-imports"
      aria-labelledby="admin-review-title"
    >
      <div className="admin-catalog-heading">
        <h1 id="admin-review-title">Depositi importati</h1>
        <OutboundLink className="admin-secondary" href={sourceUrl}>
          Archivio ufficiale <ArrowUpRight size={15} aria-hidden="true" />
        </OutboundLink>
      </div>
      <div className="admin-import-toolbar">
        <ImportPollsButton
          importPolls={async () => {
            const result = await importPolls();
            if (result.pollKind) setSelection({ kind: result.pollKind, hash });
            setFilter("all");
            return result.notice;
          }}
        />
        {review?.checkedAt && (
          <p>
            Ultimo controllo{" "}
            <time dateTime={review.checkedAt}>
              {localTime.format(new Date(review.checkedAt))}
            </time>
            {!review.complete && " · esito parziale"}
          </p>
        )}
      </div>
      <ManualDraftForm
        addDraft={async (form) => {
          setSelection({ kind: await addDraft(form), hash });
          setFilter("all");
        }}
      />
      <div
        className="admin-import-filters"
        role="group"
        aria-label="Tipo di sondaggio"
      >
        {kindFilters.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={kind === id}
            onClick={() => {
              setSelection({ kind: id, hash });
              setFilter("all");
            }}
          >
            {label}
            <span>{rows.filter((row) => row.kind === id).length}</span>
          </button>
        ))}
      </div>
      <div
        className="admin-import-filters"
        role="group"
        aria-label="Filtra per stato del PDF"
      >
        {reviewFilters.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={activeFilter === id}
            onClick={() => {
              setSelection({ kind, hash });
              setFilter(id);
            }}
          >
            {label}
            <span>
              {id === "all"
                ? categoryRows.length
                : categoryRows.filter((row) => row.verification === id).length}
            </span>
          </button>
        ))}
      </div>
      <div
        className="admin-import-table-scroll"
        role="region"
        aria-label="Tabella depositi"
        tabIndex={0}
      >
        <table
          className="admin-import-table"
          aria-label="Depositi in ordine di acquisizione"
          role="table"
        >
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">
                Deposito
              </th>
              <th scope="col" role="columnheader">
                Istituto e committente
              </th>
              <th scope="col" role="columnheader">
                Date
              </th>
              <th scope="col" role="columnheader">
                Verifica PDF
              </th>
              <th scope="col" role="columnheader">
                Dati
              </th>
              <th scope="col" role="columnheader">
                Azioni
              </th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {visibleRows.length === 0 && (
              <tr role="row">
                <td colSpan={6} className="admin-import-empty" role="cell">
                  Nessun deposito per questo stato.
                </td>
              </tr>
            )}
            {visibleRows.map(({ deposit, saved, verification, kind }) => {
              const { documentId, importedAt, publishedAt } = deposit;
              const poll = results.get(documentId);
              const extraction = prepared.get(documentId);
              const job = jobs.get(documentId);
              const extractionJob = job?.status;
              const latestResult =
                extractionJob === "completed" ? job?.result : null;
              const latestCount =
                latestResult?.status === "ready"
                  ? latestResult.poll.results.length
                  : latestResult?.status === "incomplete"
                    ? latestResult.results.filter(({ share }) => share !== null)
                        .length
                    : 0;
              const showLatest =
                latestResult &&
                latestResult.dataVersion !== extraction?.dataVersion;
              const extracting =
                extractionJob === "queued" || extractionJob === "running";
              const extractionStatus =
                extractionJob === "queued"
                  ? "Estrazione in coda"
                  : extractionJob === "running"
                    ? "Estrazione in corso"
                    : extractionJob === "failed"
                      ? "Estrazione non riuscita"
                      : latestResult
                        ? latestResult.status === "scenarios"
                          ? `Job completato · ${latestResult.scenarios.length} scenari`
                          : latestCount > 0
                            ? latestResult.status === "incomplete"
                              ? `Estrazione parziale · ${latestCount} quote`
                              : `Job completato · ${latestCount} quote lette`
                            : "Job completato · nessuna quota letta"
                        : null;
              const inHistory = archived.has(documentId);
              const inScenarioHistory = archivedScenarios.has(documentId);
              const alreadyPublished = published.has(documentId);
              const canExtract =
                verification === "approved" &&
                !alreadyPublished &&
                !inHistory &&
                !extracting &&
                (!extraction || extraction.status === "incomplete");
              const canPrepare = canExtract && kind !== "scenarios";
              const availableForArchive =
                verification === "approved" &&
                !inHistory &&
                !inScenarioHistory &&
                !alreadyPublished &&
                !extracting;
              const canArchive =
                availableForArchive &&
                kind !== "scenarios" &&
                extraction?.status === "ready";
              const canArchiveScenarios =
                availableForArchive && extraction?.status === "scenarios";
              const hasDetail =
                !!poll ||
                !!extraction ||
                !!latestResult ||
                canExtract ||
                extracting;
              const pdf = `/admin/importazioni/sondaggio-${documentId}.pdf`;
              const expanded = hasDetail && expandedDeposit === documentId;
              const detailId = `dati-deposito-${documentId}`;
              return (
                <Fragment key={documentId}>
                  <tr
                    id={`deposito-${documentId}`}
                    className="admin-import-row"
                    role="row"
                  >
                    <th scope="row" role="rowheader">
                      <span className="admin-import-id">
                        #{documentId}
                        {deposit.origin === "manual" && " · PDF manuale"}
                      </span>
                      <span className="admin-import-title">
                        {deposit.title}
                      </span>
                    </th>
                    <td role="cell">
                      <span className="admin-import-institute">
                        {deposit.pollster}
                      </span>
                      <span className="admin-import-meta">
                        {deposit.commissioner}
                      </span>
                    </td>
                    <td className="admin-import-dates" role="cell">
                      {publishedAt && (
                        <span>
                          Pubbl.{" "}
                          <time dateTime={publishedAt}>
                            {localDate.format(new Date(publishedAt))}
                          </time>
                        </span>
                      )}
                      {importedAt && (
                        <span>
                          Acq.{" "}
                          <time dateTime={importedAt}>
                            {localTime.format(new Date(importedAt))}
                          </time>
                        </span>
                      )}
                      {!publishedAt && !importedAt && "—"}
                    </td>
                    <td role="cell">
                      <span
                        className="admin-import-status"
                        data-status={verification}
                        role="status"
                      >
                        {verificationLabels[verification]}
                      </span>
                      {saved && (
                        <time
                          className="admin-import-meta admin-import-decision-date"
                          dateTime={saved.decidedAt}
                        >
                          {localTime.format(new Date(saved.decidedAt))}
                        </time>
                      )}
                    </td>
                    <td role="cell">
                      {alreadyPublished ? (
                        <span className="admin-import-meta">
                          Già nel dataset pubblico
                        </span>
                      ) : hasDetail ? (
                        <>
                          {extractionStatus && (
                            <span
                              className="admin-import-meta admin-import-extraction-state"
                              role="status"
                            >
                              {extractionStatus}
                            </span>
                          )}
                          {extraction && !extracting && (
                            <span
                              className="admin-import-meta admin-import-extraction-state"
                              data-state={extraction.status}
                            >
                              {extraction.status === "ready"
                                ? inHistory
                                  ? publishOnline
                                    ? "Pubblicato sul sito"
                                    : "Pubblicato in locale"
                                  : extraction.origin === "pdf"
                                    ? "Estrazione da controllare"
                                    : "Pronto per la pubblicazione"
                                : extraction.status === "duplicate"
                                  ? "Duplicato"
                                  : extraction.status === "scenarios"
                                    ? inScenarioHistory
                                      ? "Scenari nello storico locale"
                                      : "Scenari fuori dalle medie"
                                    : "Incompleto"}
                            </span>
                          )}
                          {extraction?.status === "ready" && (
                            <span className="admin-import-meta admin-import-extraction-state">
                              {averageLabels[extraction.averagePolicy]}
                            </span>
                          )}
                          <button
                            className="admin-secondary admin-import-data-toggle"
                            type="button"
                            aria-expanded={expanded}
                            aria-controls={detailId}
                            onClick={() =>
                              setExpandedDeposit(expanded ? null : documentId)
                            }
                          >
                            {expanded ? "Chiudi dati" : "Vedi dati"}
                            <ChevronDown size={14} aria-hidden="true" />
                          </button>
                        </>
                      ) : (
                        <span className="admin-import-meta">
                          {verification === "approved"
                            ? "Da estrarre"
                            : verification === "discarded"
                              ? "—"
                              : "Dopo validazione"}
                        </span>
                      )}
                    </td>
                    <td className="admin-import-action-cell" role="cell">
                      <div className="admin-import-actions">
                        <a
                          className="admin-secondary"
                          href={`${pdf}?view=1`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <FileText size={15} aria-hidden="true" /> Verifica PDF
                        </a>
                        <a
                          className="admin-secondary admin-import-download"
                          href={pdf}
                          download
                          aria-label="Scarica PDF"
                          title="Scarica PDF"
                        >
                          <ArrowDownToLine size={16} aria-hidden="true" />
                        </a>
                        <DecisionControls
                          deposit={deposit}
                          saved={saved}
                          decide={async (change) => {
                            await decide(change);
                            if (change.decision === "approved")
                              setExpandedDeposit(documentId);
                          }}
                        />
                        {canArchive && extraction.origin !== "pdf" && (
                          <ArchivePollButton
                            key={extraction.dataVersion ?? deposit.pdfSha256}
                            extraction={extraction}
                            archivePoll={archivePoll}
                            publishOnline={publishOnline}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                  {hasDetail && (
                    <tr
                      id={detailId}
                      className="admin-import-detail"
                      hidden={!expanded}
                      role="row"
                    >
                      <td colSpan={6} role="cell">
                        {expanded && (
                          <section
                            aria-label={`Dati del deposito ${documentId}`}
                          >
                            {extraction ? (
                              <ExtractionDetails
                                extraction={extraction}
                                archive={archive}
                                pdf={pdf}
                              />
                            ) : (
                              poll && (
                                <>
                                  <h3>Dati estratti da verificare</h3>
                                  <DraftResults
                                    poll={poll}
                                    archive={archive}
                                    pdf={pdf}
                                  />
                                </>
                              )
                            )}
                            {showLatest && (
                              <details className="admin-review-issues mt-2">
                                <summary>Esito dell’ultimo job PDF</summary>
                                <ExtractionDetails
                                  extraction={latestResult}
                                  archive={archive}
                                  pdf={pdf}
                                />
                              </details>
                            )}
                            {canArchive && extraction.origin === "pdf" && (
                              <>
                                <ArchivePollButton
                                  key={extraction.dataVersion}
                                  extraction={extraction}
                                  archivePoll={archivePoll}
                                  publishOnline={publishOnline}
                                />
                                <details className="admin-review-issues mt-2">
                                  <summary>Correggi i dati estratti</summary>
                                  <PollPreparationForm
                                    key={extraction.dataVersion}
                                    initial={extraction}
                                    deposit={deposit}
                                    prepare={preparePoll}
                                  />
                                </details>
                              </>
                            )}
                            {canArchiveScenarios && (
                              <ArchivePollButton
                                key={extraction.dataVersion}
                                extraction={extraction}
                                archivePoll={archivePoll}
                                publishOnline={publishOnline}
                              />
                            )}
                            {extracting && (
                              <p className="admin-review-note">
                                I dati compariranno qui quando il job avrà
                                finito.
                              </p>
                            )}
                            {canExtract && (
                              <ExtractPollButton
                                deposit={deposit}
                                extractPoll={extractPoll}
                              />
                            )}
                            {canPrepare && (
                              <PollPreparationForm
                                key={
                                  extraction?.dataVersion ?? deposit.pdfSha256
                                }
                                initial={
                                  extraction?.status === "incomplete"
                                    ? extraction
                                    : undefined
                                }
                                deposit={deposit}
                                prepare={preparePoll}
                              />
                            )}
                          </section>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {review && (
        <footer className="admin-import-footer">
          {(review.warnings.length > 0 || review.unavailable.length > 0) && (
            <details className="admin-review-issues">
              <summary>
                Esito del controllo
                {review.unavailable.length > 0 &&
                  ` · ${review.unavailable.length} da ricontrollare`}
              </summary>
              <ul>
                {review.warnings.map((warning, index) => (
                  <li key={index}>{warning}</li>
                ))}
                {review.unavailable.map((item, index) => (
                  <li key={`${item.submittedAt}-${index}`}>
                    {localDate.format(new Date(item.submittedAt))} ·{" "}
                    {item.pollster} / {item.commissioner} · {item.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <a
            className="admin-secondary"
            href="/admin/importazioni/bozza.json"
            download
          >
            <ArrowDownToLine size={16} aria-hidden="true" /> Esporta JSON
          </a>
        </footer>
      )}
    </section>
  );
}
