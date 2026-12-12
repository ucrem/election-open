import {
  ArrowDownToLine,
  ArrowUpRight,
  Archive,
  Check,
  FileText,
  TriangleAlert,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  useActionState,
  useEffect,
  useState,
  useSyncExternalStore,
  type FormEvent,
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
import type { DepositSourceLink } from "@/lib/admin-poll-sources";
import { ImportPollsButton } from "./import-button";
import { ManualDraftForm } from "./manual-draft-form";
import { PollDetailsButton, PollDrawer } from "./poll-drawer";
import { pollDepositPdfHref, pollSourceHref } from "./poll-navigation";
import { PollPreparationForm } from "./poll-preparation-form";
import styles from "./poll-table.module.css";

const localDate = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const localTime = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Rome",
});
const compactDate = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "short",
  timeZone: "UTC",
});
const compactTime = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "short",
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
  onFollowDeposit,
}: {
  extraction: NationalVoteExtraction;
  archive: Survey[];
  pdf: string;
  onFollowDeposit?: () => void;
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
              onClick={onFollowDeposit}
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

const missingCoalition = "Manca la composizione delle coalizioni.";
const coalitionFieldsId = "deposit-coalition-fields";

type ArchiveIssue = {
  status?: PollArchiveResult["status"];
  message: string;
};

const archiveIssueMessages: Partial<
  Record<PollArchiveResult["status"], string>
> = {
  "not-ready": "Il deposito è cambiato. Controlla la riga aggiornata.",
  "coalition-review-required": missingCoalition,
  "invalid-coalition-review": "Controlla le liste assegnate alle coalizioni.",
  "pointer-changed": "La versione online è cambiata. Riprova.",
  "publication-blocked": "La pubblicazione dei sondaggi è sospesa.",
  "publication-unavailable":
    "La versione online non è disponibile. Riprova tra poco.",
};

function ArchivePollButton({
  extraction,
  archivePoll,
  publishOnline,
  coalitionReviewRequired = false,
  publicationIssue,
  onPublicationIssue,
}: {
  extraction:
    Extract<NationalVoteExtraction, { status: "ready" }> | ScenarioExtraction;
  archivePoll: (request: PollArchiveRequest) => Promise<PollArchiveResult>;
  publishOnline: boolean;
  coalitionReviewRequired?: boolean;
  publicationIssue?: ArchiveIssue;
  onPublicationIssue?: (issue?: ArchiveIssue) => void;
}) {
  const [localIssue, setLocalIssue] = useState<ArchiveIssue>();
  const [pending, setPending] = useState(false);
  const automatic = extraction.origin === "pdf";
  const scenarios = extraction.status === "scenarios";
  const publish = publishOnline && !scenarios;
  const ballot = extraction.status === "ready" ? extraction.poll : undefined;
  const issue = publish ? publicationIssue : localIssue;
  const reportIssue = publish ? onPublicationIssue : setLocalIssue;
  const duplicate = issue?.status === "duplicate";
  const needsCoalition = publish && coalitionReviewRequired;
  const failure = publish
    ? "Impossibile pubblicare la rilevazione. Riprova."
    : "Impossibile salvare i dati nello storico. Riprova.";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || duplicate) return;
    const data = new FormData(event.currentTarget);
    const { documentId, pdfSha256, dataVersion } = extraction;
    let coalitionComposition: PollArchiveRequest["coalitionComposition"];
    if (needsCoalition && ballot) {
      const source = String(data.get("coalitionSource") ?? "").trim();
      if (!URL.canParse(source) || new URL(source).protocol !== "https:") {
        reportIssue?.({
          message: "Inserisci il link HTTPS alla fonte della composizione.",
        });
        return;
      }
      const lists = (side: string) =>
        ballot.results.flatMap(({ label }, index) =>
          data.get("coalition-" + index) === side ? [label] : [],
        );
      coalitionComposition = {
        source,
        centreLeft: lists("centreLeft"),
        centreRight: lists("centreRight"),
      };
      if (
        !coalitionComposition.centreLeft.length ||
        !coalitionComposition.centreRight.length
      ) {
        reportIssue?.({
          message:
            "Indica almeno una lista per ciascuna coalizione, come riportato dalla fonte.",
        });
        return;
      }
    }

    setPending(true);
    try {
      const result = await archivePoll({
        documentId,
        pdfSha256,
        dataVersion,
        confirmed: automatic || scenarios,
        publish,
        coalitionComposition,
      });
      const { status } = result;
      if (
        status === "published" ||
        status === "archived" ||
        status === "already-archived"
      ) {
        reportIssue?.();
      } else {
        const message =
          status === "duplicate"
            ? "Duplicato del deposito #" + result.duplicateOf + "."
            : (archiveIssueMessages[status] ?? failure);
        reportIssue?.({ status, message });
      }
    } catch {
      reportIssue?.({ message: failure });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className={styles.archiveForm}>
      {needsCoalition && ballot && !duplicate && (
        <fieldset
          className={styles.coalitionFields}
          id={coalitionFieldsId}
          disabled={pending}
          aria-describedby="deposit-coalition-instructions"
        >
          <legend>Composizione delle coalizioni</legend>
          <p id="deposit-coalition-instructions">
            Inserisci la fonte e assegna le liste secondo la composizione
            riportata. Lascia «Non assegnata» per le liste fuori dalle
            coalizioni.
          </p>
          <label className={styles.coalitionSource}>
            Fonte della composizione
            <input
              name="coalitionSource"
              type="url"
              placeholder="https://…"
              defaultValue={ballot.publicationUrl}
              required
            />
          </label>
          <div>
            {ballot.results.map(({ label }, index) => (
              <label key={label} className={styles.coalitionList}>
                <span>{label}</span>
                <select name={"coalition-" + index} defaultValue="">
                  <option value="">Non assegnata</option>
                  <option value="centreLeft">Centrosinistra</option>
                  <option value="centreRight">Centrodestra</option>
                </select>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {issue && (
        <p className={styles.publicationError} role="alert">
          {issue.message}
        </p>
      )}
      {!duplicate && (
        <button className="admin-secondary" disabled={pending}>
          <Archive size={15} aria-hidden="true" />
          {pending
            ? publish
              ? "Pubblicazione in corso…"
              : "Salvataggio in corso…"
            : scenarios
              ? "Aggiungi gli scenari allo storico"
              : publish
                ? "Valida e pubblica"
                : automatic
                  ? "Valida e aggiungi all’archivio locale"
                  : "Aggiungi all’archivio locale"}
        </button>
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

type DepositReviewRow = {
  deposit: PollReview["deposits"][number];
  saved?: PollDecision;
  source?: DepositSourceLink;
  kind: PollKind;
  verification: keyof typeof verificationLabels;
  handledInSources: boolean;
};

type DepositActions = {
  publishOnline: boolean;
  decide: (change: PollDecisionChange) => Promise<void>;
  archivePoll: (request: PollArchiveRequest) => Promise<PollArchiveResult>;
  preparePoll: (input: PollPreparation) => Promise<void>;
  extractPoll: (request: PollDocument) => Promise<void>;
};

function verificationLabel(row: DepositReviewRow) {
  if (row.source?.state === "validated") return "Validato in Fonti";
  if (row.source?.state === "ready") return "Da validare in Fonti";
  return verificationLabels[row.verification];
}

function extractionCount(extraction?: NationalVoteExtraction | null) {
  if (extraction?.status === "ready") return extraction.poll.results.length;
  if (extraction?.status === "scenarios")
    return `${extraction.scenarios.length} scenari`;
  if (extraction?.status === "incomplete")
    return (
      extraction.results.filter(({ share }) => share !== null).length ||
      undefined
    );
}

function DepositReviewContent({
  row,
  poll,
  extraction,
  job,
  inHistory,
  inScenarioHistory,
  alreadyPublished,
  coalitionReviewRequired,
  publicationIssue,
  onPublicationIssue,
  archive,
  actions,
  onClose,
}: {
  row: DepositReviewRow;
  poll?: ReviewPoll;
  extraction?: NationalVoteExtraction;
  job?: PollExtractionJob;
  inHistory: boolean;
  inScenarioHistory: boolean;
  alreadyPublished: boolean;
  coalitionReviewRequired: boolean;
  publicationIssue?: ArchiveIssue;
  onPublicationIssue: (issue?: ArchiveIssue) => void;
  archive: Survey[];
  actions: DepositActions;
  onClose: () => void;
}) {
  const { deposit, saved, source, kind, handledInSources } = row;
  const pdf = pollDepositPdfHref(deposit.documentId);
  const latest = job?.status === "completed" ? job.result : null;
  const showLatest = latest && latest.dataVersion !== extraction?.dataVersion;
  const extracting = job?.status === "queued" || job?.status === "running";
  const canWork =
    saved?.decision === "approved" &&
    !alreadyPublished &&
    !inHistory &&
    !extracting;
  const canExtract =
    canWork && (!extraction || extraction.status === "incomplete");
  const canArchive =
    saved?.decision === "approved" &&
    !alreadyPublished &&
    !extracting &&
    (actions.publishOnline || !inHistory) &&
    !inScenarioHistory &&
    kind !== "scenarios" &&
    extraction?.status === "ready";
  const canArchiveScenarios =
    canWork && !inScenarioHistory && extraction?.status === "scenarios";

  return (
    <>
      <header className={styles.drawerHeader}>
        <div className={styles.drawerHeading}>
          <div>
            <p className={styles.meta}>Deposito n. {deposit.documentId}</p>
            <h2 id="poll-deposit-title">{deposit.title}</h2>
          </div>
          <button
            type="button"
            className={`admin-secondary ${styles.close}`}
            aria-label="Chiudi deposito"
            onClick={onClose}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
      </header>
      <div
        className={`${styles.drawerBody} ${styles.documents} ${styles.depositDetails}`}
      >
        <section aria-label="Scheda del deposito">
          <dl className={styles.facts}>
            <div>
              <dt>Istituto</dt>
              <dd>{deposit.pollster}</dd>
            </div>
            <div>
              <dt>Committente</dt>
              <dd>{deposit.commissioner}</dd>
            </div>
            {deposit.publishedAt && (
              <div>
                <dt>Pubblicato il</dt>
                <dd>
                  <time dateTime={deposit.publishedAt}>
                    {localDate.format(new Date(deposit.publishedAt))}
                  </time>
                </dd>
              </div>
            )}
            {deposit.importedAt && (
              <div>
                <dt>Acquisito il</dt>
                <dd>
                  <time dateTime={deposit.importedAt}>
                    {localTime.format(new Date(deposit.importedAt))}
                  </time>
                </dd>
              </div>
            )}
            <div>
              <dt>Validazione</dt>
              <dd>
                {verificationLabel(row)}
                {saved && !handledInSources && (
                  <>
                    {" "}
                    ·{" "}
                    <time dateTime={saved.decidedAt}>
                      {localTime.format(new Date(saved.decidedAt))}
                    </time>
                  </>
                )}
              </dd>
            </div>
            {deposit.origin === "manual" && (
              <div>
                <dt>Origine</dt>
                <dd>PDF caricato manualmente</dd>
              </div>
            )}
            {source && (
              <div>
                <dt>Fonte</dt>
                <dd>
                  <Link href={pollSourceHref(source.series, source.surveyDate)}>
                    Apri rilevazione in Fonti
                  </Link>
                </dd>
              </div>
            )}
          </dl>
          {alreadyPublished && (
            <p className="admin-review-note">Già nel dataset pubblico</p>
          )}
          {inHistory && !alreadyPublished && (
            <p className="admin-review-note">
              {actions.publishOnline
                ? "Nell’archivio per la pubblicazione. Verifica lo stato in «Pubblicazione dei dati»."
                : "Nell’archivio locale"}
            </p>
          )}
          {canArchive &&
            coalitionReviewRequired &&
            publicationIssue?.status !== "duplicate" && (
              <p className={styles.coalitionWarning}>
                <TriangleAlert size={16} aria-hidden="true" />
                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById(coalitionFieldsId)
                      ?.querySelector("input")
                      ?.focus()
                  }
                >
                  {missingCoalition} Vai alla composizione
                </button>
              </p>
            )}
          {inScenarioHistory && (
            <p className="admin-review-note">Scenari nello storico locale</p>
          )}
          {extraction?.status === "ready" && (
            <p className="admin-review-note">
              {averageLabels[extraction.averagePolicy]}
            </p>
          )}
        </section>
        {(extraction || poll) && (
          <section aria-label={`Dati del deposito ${deposit.documentId}`}>
            {extraction ? (
              <ExtractionDetails
                extraction={extraction}
                archive={archive}
                pdf={pdf}
                onFollowDeposit={onClose}
              />
            ) : (
              poll && (
                <>
                  <h3>Dati estratti da verificare</h3>
                  <DraftResults poll={poll} archive={archive} pdf={pdf} />
                </>
              )
            )}
          </section>
        )}
        {showLatest && (
          <details className="admin-review-issues">
            <summary>Esito dell’ultimo job PDF</summary>
            <ExtractionDetails
              extraction={latest}
              archive={archive}
              pdf={pdf}
              onFollowDeposit={onClose}
            />
          </details>
        )}
        {job?.status === "failed" && (
          <p className="admin-review-note" role="status">
            Estrazione non riuscita
          </p>
        )}
        {extracting && (
          <p className="admin-review-note" role="status">
            I dati compariranno qui quando l’estrazione sarà terminata.
          </p>
        )}
        {canArchive && extraction.origin === "pdf" && (
          <div>
            <ArchivePollButton
              key={extraction.dataVersion}
              extraction={extraction}
              archivePoll={actions.archivePoll}
              publishOnline={actions.publishOnline}
              coalitionReviewRequired={coalitionReviewRequired}
              publicationIssue={publicationIssue}
              onPublicationIssue={onPublicationIssue}
            />
            {!inHistory && (
              <details className="admin-review-issues mt-2">
                <summary>Correggi i dati estratti</summary>
                <PollPreparationForm
                  key={extraction.dataVersion}
                  initial={extraction}
                  deposit={deposit}
                  prepare={actions.preparePoll}
                />
              </details>
            )}
          </div>
        )}
        {canArchiveScenarios && (
          <ArchivePollButton
            key={extraction.dataVersion}
            extraction={extraction}
            archivePoll={actions.archivePoll}
            publishOnline={actions.publishOnline}
          />
        )}
        {canExtract && (
          <div>
            <ExtractPollButton
              deposit={deposit}
              extractPoll={actions.extractPoll}
            />
            {kind !== "scenarios" && (
              <PollPreparationForm
                key={extraction?.dataVersion ?? deposit.pdfSha256}
                initial={
                  extraction?.status === "incomplete" ? extraction : undefined
                }
                deposit={deposit}
                prepare={actions.preparePoll}
              />
            )}
          </div>
        )}
      </div>
      <footer className={styles.drawerFooter}>
        <div className="admin-import-actions">
          <OutboundLink className="admin-secondary" href={`${pdf}?view=1`}>
            <FileText size={15} aria-hidden="true" /> Apri PDF
          </OutboundLink>
          <a className="admin-secondary" href={pdf} download>
            <ArrowDownToLine size={15} aria-hidden="true" /> Scarica PDF
          </a>
          {!handledInSources && (
            <DecisionControls
              deposit={deposit}
              saved={saved}
              decide={actions.decide}
            />
          )}
          {canArchive && extraction.origin !== "pdf" && (
            <ArchivePollButton
              key={extraction.dataVersion ?? deposit.pdfSha256}
              extraction={extraction}
              archivePoll={actions.archivePoll}
              publishOnline={actions.publishOnline}
            />
          )}
        </div>
      </footer>
    </>
  );
}

export function OfficialPollReview({
  review,
  archive,
  sourceUrl,
  importPolls,
  addDraft,
  decisions,
  sourceLinks,
  extractions,
  extractionJobs,
  archivedDocumentIds,
  archivedScenarioDocumentIds,
  publishedDocumentIds,
  coalitionReviewRequiredIds,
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
  sourceLinks: DepositSourceLink[];
  extractions: NationalVoteExtraction[];
  extractionJobs: PollExtractionJob[];
  archivedDocumentIds: number[];
  archivedScenarioDocumentIds: number[];
  publishedDocumentIds: number[];
  coalitionReviewRequiredIds: number[];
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
  const [selectedDeposit, setSelectedDeposit] = useState<number | null>(null);
  const [publicationFeedback, setPublicationFeedback] = useState<
    Record<
      number,
      { issue: ArchiveIssue; coalitionRequired: boolean } | undefined
    >
  >({});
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
  const published = new Map(
    archive
      .filter(({ documentId }) => !archived.has(documentId))
      .map((poll) => [poll.documentId, poll]),
  );
  const publicDeposits = new Set([
    ...published.keys(),
    ...publishedDocumentIds,
  ]);
  const needsCoalition = new Set(coalitionReviewRequiredIds);
  const requiresCoalition = (documentId: number) =>
    needsCoalition.has(documentId) ||
    publicationFeedback[documentId]?.coalitionRequired === true;
  const reviewed = new Map(
    decisions.map((decision) => [decision.documentId, decision]),
  );
  const sources = new Map(
    sourceLinks.map((source) => [source.documentId, source]),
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
  const rows: DepositReviewRow[] = deposits.map((deposit) => {
    const saved = reviewed.get(deposit.documentId);
    const source = sources.get(deposit.documentId);
    const extraction = prepared.get(deposit.documentId);
    const kind =
      extraction?.status === "scenarios"
        ? "scenarios"
        : (deposit.pollKind ??
          (results.has(deposit.documentId) || extraction?.status === "ready"
            ? "standard"
            : "unclassified"));
    const verification: keyof typeof verificationLabels =
      source?.state === "validated"
        ? "approved"
        : source?.state === "ready"
          ? "pending"
          : (saved?.decision ?? "pending");
    return {
      deposit,
      saved,
      kind,
      source,
      verification,
      handledInSources:
        source?.state === "validated" || source?.state === "ready",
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
  const selectedRow = rows.find(
    ({ deposit }) => deposit.documentId === selectedDeposit,
  );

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
            {review.latestDepositOn && (
              <>
                {" · Ultimo deposito visibile nell’archivio: "}
                <time dateTime={review.latestDepositOn}>
                  {localDate.format(new Date(review.latestDepositOn))}
                </time>
              </>
            )}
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
        aria-label="Filtra per stato della validazione"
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
        className={styles.tableScroll}
        role="region"
        aria-label="Tabella depositi"
        tabIndex={0}
      >
        <table className={`${styles.table} ${styles.surveyTable}`}>
          <caption className="sr-only">
            Depositi in ordine di acquisizione
          </caption>
          <thead>
            <tr>
              <th scope="col" title="Data di pubblicazione">
                Data
              </th>
              <th scope="col">Istituto</th>
              <th scope="col">Validazione</th>
              <th scope="col">Committente</th>
              <th scope="col">Documento</th>
              <th scope="col">Acquisito</th>
              <th scope="col" className={styles.numericCell}>
                Risultati acquisiti
              </th>
              <th scope="col">Deposito</th>
              <th scope="col" className={styles.optionCell}>
                Opzioni
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 && (
              <tr>
                <td colSpan={9} className={styles.muted}>
                  Nessun deposito per questo stato.
                </td>
              </tr>
            )}
            {visibleRows.map((row) => {
              const { deposit, source, saved, verification, handledInSources } =
                row;
              const { documentId, publishedAt, importedAt } = deposit;
              const pdf = pollDepositPdfHref(documentId);
              const job = jobs.get(documentId);
              const quoteCount =
                source?.quoteCount ??
                extractionCount(prepared.get(documentId)) ??
                extractionCount(job?.result) ??
                results.get(documentId)?.results.length ??
                published.get(documentId)?.results.length;
              const quoteStatus =
                job?.status === "queued"
                  ? "In coda"
                  : job?.status === "running"
                    ? "In lettura"
                    : "—";
              const open = () => setSelectedDeposit(documentId);
              const publicationIssue = publicDeposits.has(documentId)
                ? undefined
                : publicationFeedback[documentId]?.issue;
              const showCoalitionWarning =
                !publicDeposits.has(documentId) &&
                requiresCoalition(documentId);
              const state =
                verification === "approved" || source?.state === "ready"
                  ? "approved"
                  : verification === "discarded"
                    ? "discarded"
                    : "incomplete";
              return (
                <tr
                  id={`deposito-${documentId}`}
                  className={`${styles.surveyRow} ${styles.depositRow}`}
                  key={documentId}
                >
                  <td className={styles.dateCell}>
                    {publishedAt ? (
                      <time dateTime={publishedAt}>
                        {compactDate.format(new Date(publishedAt))}
                      </time>
                    ) : (
                      "—"
                    )}
                  </td>
                  <th scope="row">{deposit.pollster}</th>
                  <td>
                    {source && handledInSources ? (
                      <Link
                        className={styles.status}
                        data-state={state}
                        href={pollSourceHref(source.series, source.surveyDate)}
                      >
                        {verificationLabel(row)}
                      </Link>
                    ) : (
                      <span className={styles.status} data-state={state}>
                        {verificationLabel(row)}
                      </span>
                    )}
                    {showCoalitionWarning && (
                      <p className={styles.coalitionWarning}>
                        <TriangleAlert size={15} aria-hidden="true" />
                        <span>
                          <strong className={styles.feedbackLabel}>
                            Pubblicazione bloccata
                          </strong>
                          {missingCoalition}
                        </span>
                      </p>
                    )}
                    {publicationIssue &&
                      publicationIssue.status !==
                        "coalition-review-required" && (
                        <p className={styles.publicationError}>
                          <strong className={styles.feedbackLabel}>
                            Errore di pubblicazione
                          </strong>
                          {publicationIssue.message}
                        </p>
                      )}
                  </td>
                  <td>{deposit.commissioner}</td>
                  <td className={styles.documentCell}>
                    <OutboundLink
                      href={`${pdf}?view=1`}
                      title={`Apri PDF del deposito ${documentId}`}
                    >
                      {deposit.title}
                    </OutboundLink>
                  </td>
                  <td className={styles.dateCell}>
                    {importedAt ? (
                      <time dateTime={importedAt}>
                        {compactTime.format(new Date(importedAt))}
                      </time>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className={styles.numericCell}>
                    {typeof quoteCount === "number"
                      ? `${quoteCount} ${quoteCount === 1 ? "voce" : "voci"}`
                      : (quoteCount ?? quoteStatus)}
                  </td>
                  <td className={styles.dateCell}>n. {documentId}</td>
                  <td className={styles.optionCell}>
                    <div className={styles.rowActions}>
                      <PollDetailsButton
                        label={`Apri deposito n. ${documentId}`}
                        panel="poll-deposit-detail"
                        onClick={open}
                      />
                      {!handledInSources && saved?.decision !== "approved" && (
                        <button
                          className={`admin-secondary ${styles.primaryAction}`}
                          type="button"
                          aria-label={`Valida PDF del deposito ${documentId}`}
                          aria-haspopup="dialog"
                          aria-controls="poll-deposit-detail"
                          onClick={open}
                        >
                          Valida PDF
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <PollDrawer
        id="poll-deposit-detail"
        titleId="poll-deposit-title"
        className={styles.documentDrawer}
        open={Boolean(selectedRow)}
        onClose={() => setSelectedDeposit(null)}
      >
        {selectedRow && (
          <DepositReviewContent
            key={selectedRow.deposit.documentId}
            row={selectedRow}
            poll={results.get(selectedRow.deposit.documentId)}
            extraction={prepared.get(selectedRow.deposit.documentId)}
            job={jobs.get(selectedRow.deposit.documentId)}
            inHistory={archived.has(selectedRow.deposit.documentId)}
            inScenarioHistory={archivedScenarios.has(
              selectedRow.deposit.documentId,
            )}
            alreadyPublished={publicDeposits.has(
              selectedRow.deposit.documentId,
            )}
            coalitionReviewRequired={requiresCoalition(
              selectedRow.deposit.documentId,
            )}
            publicationIssue={
              publicationFeedback[selectedRow.deposit.documentId]?.issue
            }
            onPublicationIssue={(issue) => {
              const { documentId } = selectedRow.deposit;
              setPublicationFeedback((previous) => ({
                ...previous,
                [documentId]: issue && {
                  issue,
                  coalitionRequired:
                    issue.status === "coalition-review-required" ||
                    previous[documentId]?.coalitionRequired === true,
                },
              }));
            }}
            archive={archive}
            actions={{
              publishOnline,
              decide,
              archivePoll,
              preparePoll,
              extractPoll,
            }}
            onClose={() => setSelectedDeposit(null)}
          />
        )}
      </PollDrawer>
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
