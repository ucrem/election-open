"use client";

import { ChevronDown, Copy, LoaderCircle } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { CoalitionComposition } from "@/lib/coalition-composition";
import { normalizeLabel } from "@/lib/electoral-lists";
import tableStyles from "./poll-table.module.css";
import styles from "./publication-controls.module.css";

export type PublicationVersion = {
  publicationId: string;
  latestPollPublishedAt: string;
};

type CoalitionPoll = {
  documentId: number;
  publishedAt: string;
  pollster: string;
  commissioner: string;
  labels: string[];
  ballotHash: string;
  source?: string;
  composition?: CoalitionComposition;
};

type Candidate = {
  expected: string | null;
  active: PublicationVersion | null;
  coalitionPolls: CoalitionPoll[];
  manifest: PublicationVersion;
};

type PublicationAction = "validate" | "publish" | "rollback";
type Feedback = { message: string; error?: boolean };

const italianDate = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "long",
  timeZone: "UTC",
});

function PollDate({ date }: { date: string }) {
  return <time dateTime={date}>{italianDate.format(new Date(date))}</time>;
}

function PublicationVersionRow({
  label,
  version,
  status,
  state,
  onCopy,
}: {
  label: string;
  version: PublicationVersion | null | undefined;
  status: string;
  state?: "ready" | "incomplete";
  onCopy: (feedback: Feedback) => void;
}) {
  return (
    <tr>
      <th scope="row">
        <span className={styles.versionLabel}>{label}</span>
        {version && (
          <button
            className={styles.copy}
            type="button"
            aria-label={"Copia identificativo · " + label}
            title="Copia identificativo"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(version.publicationId);
                onCopy({ message: "Identificativo copiato." });
              } catch {
                onCopy({
                  message:
                    "Copia manualmente l’identificativo " +
                    version.publicationId,
                  error: true,
                });
              }
            }}
          >
            <Copy size={14} aria-hidden="true" />
            <code>{version.publicationId.slice(0, 8)}</code>
          </button>
        )}
      </th>
      <td>
        {version ? <PollDate date={version.latestPollPublishedAt} /> : "—"}
      </td>
      <td>
        <span className={styles.status} data-state={state}>
          {status}
        </span>
      </td>
    </tr>
  );
}

function CoalitionReviewRow({
  poll,
  busy,
  save,
}: {
  poll: CoalitionPoll;
  busy: boolean;
  save: (composition: CoalitionComposition) => void;
}) {
  const available = poll.composition;
  const [expanded, setExpanded] = useState(false);
  const formId = useId();
  const [positions, setPositions] = useState(() => {
    const left = new Set(available?.centreLeft.map(normalizeLabel));
    const right = new Set(available?.centreRight.map(normalizeLabel));
    return poll.labels.map((label) => {
      const key = normalizeLabel(label);
      return left.has(key) ? "centreLeft" : right.has(key) ? "centreRight" : "";
    });
  });
  const [source, setSource] = useState(available?.source ?? poll.source ?? "");

  return (
    <>
      <tr>
        <th scope="row">
          {poll.pollster}
          <span className={styles.meta}>
            {poll.commissioner && poll.commissioner + " · "}
            <PollDate date={poll.publishedAt} />
          </span>
        </th>
        <td>
          <span
            className={styles.status}
            data-state={available ? "ready" : "incomplete"}
          >
            {available ? "Verificata" : "Da verificare"}
          </span>
        </td>
        <td className={styles.rowAction}>
          <button
            type="button"
            className="admin-secondary"
            aria-expanded={expanded}
            aria-controls={expanded ? formId : undefined}
            aria-label={
              (expanded ? "Chiudi" : "Apri") +
              " composizione " +
              poll.pollster +
              " del " +
              italianDate.format(new Date(poll.publishedAt))
            }
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Chiudi" : "Apri"}
          </button>
        </td>
      </tr>
      {expanded && (
        <tr id={formId}>
          <td colSpan={3}>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                save({
                  source: source.trim(),
                  centreLeft: poll.labels.filter(
                    (_, index) => positions[index] === "centreLeft",
                  ),
                  centreRight: poll.labels.filter(
                    (_, index) => positions[index] === "centreRight",
                  ),
                });
              }}
            >
              <fieldset
                disabled={busy}
                className={styles.reviewForm}
                aria-label="Composizione documentata delle coalizioni"
              >
                <label className={styles.field}>
                  Fonte della composizione
                  <input
                    type="url"
                    required
                    pattern="https://.+"
                    placeholder="https://"
                    value={source}
                    onChange={(event) => setSource(event.target.value)}
                  />
                </label>
                <div className={tableStyles.tableScroll}>
                  <table className={`${tableStyles.table} ${styles.table}`}>
                    <caption className="sr-only">
                      Attribuzione delle liste
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Lista</th>
                        <th scope="col">Coalizione</th>
                      </tr>
                    </thead>
                    <tbody>
                      {poll.labels.map((label, index) => (
                        <tr key={label}>
                          <th scope="row">{label}</th>
                          <td>
                            <select
                              aria-label={label}
                              value={positions[index]}
                              onChange={(event) => {
                                const value = event.target.value;
                                if (
                                  value !== "" &&
                                  value !== "centreLeft" &&
                                  value !== "centreRight"
                                )
                                  return;
                                setPositions((current) =>
                                  current.map((position, option) =>
                                    option === index ? value : position,
                                  ),
                                );
                              }}
                            >
                              <option value="">
                                Fuori dalle due coalizioni
                              </option>
                              <option value="centreLeft">Centrosinistra</option>
                              <option value="centreRight">Centrodestra</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button
                  type="submit"
                  className="admin-secondary"
                  disabled={
                    !positions.includes("centreLeft") ||
                    !positions.includes("centreRight")
                  }
                >
                  Salva composizione
                </button>
              </fieldset>
            </form>
          </td>
        </tr>
      )}
    </>
  );
}

const publicationEndpoint = "/admin/api/pubblicazione/";

async function publicationRequest(body: object) {
  return fetch(publicationEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const actionErrors: Record<PublicationAction, string> = {
  validate: "Verifica non riuscita. Riprova tra poco.",
  publish: "Pubblicazione non riuscita. Verifica la versione e riprova.",
  rollback: "Ripristino non riuscito. Controlla l’identificativo e riprova.",
};

export function PublicationControls({
  initialActive,
}: {
  initialActive: PublicationVersion | null | undefined;
}) {
  const verifyButton = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState(initialActive);
  const [candidate, setCandidate] = useState<Candidate>();
  const [rollback, setRollback] = useState("");
  const [busy, setBusy] = useState<PublicationAction | "review">();
  const [feedback, setFeedback] = useState<Feedback>();

  async function submit(action: PublicationAction) {
    if (action !== "validate" && !candidate) return;
    setBusy(action);
    setFeedback(undefined);
    try {
      const response = await publicationRequest(
        action === "validate"
          ? { action }
          : {
              action,
              expected: candidate?.expected,
              publicationId:
                action === "publish"
                  ? candidate?.manifest.publicationId
                  : rollback.trim(),
            },
      );
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        const paused = error?.status === "publication-blocked";
        const pointerChanged = error?.status === "pointer-changed";
        if (pointerChanged) setActive(undefined);
        if (pointerChanged || (action !== "rollback" && !paused))
          setCandidate(undefined);
        setFeedback({
          message: paused
            ? "Le modifiche alla pubblicazione sono sospese."
            : pointerChanged
              ? "La versione online è cambiata. Verifica di nuovo."
              : actionErrors[action],
          error: true,
        });
        return;
      }
      if (action === "validate") {
        const validated: Candidate = await response.json();
        setActive(validated.active);
        setCandidate(validated);
      } else {
        const published: PublicationVersion = await response.json();
        setActive(published);
        setCandidate(undefined);
        setRollback("");
        setFeedback({
          message:
            action === "publish"
              ? "Versione pubblicata."
              : "Versione precedente ripristinata.",
        });
      }
    } catch {
      setCandidate(undefined);
      if (action !== "validate") setActive(undefined);
      setFeedback({ message: actionErrors[action], error: true });
    } finally {
      setBusy(undefined);
    }
  }

  async function saveReview(
    poll: CoalitionPoll,
    composition: CoalitionComposition,
  ) {
    setBusy("review");
    setFeedback(undefined);
    try {
      const response = await publicationRequest({
        action: "review-coalition",
        documentId: poll.documentId,
        publishedAt: poll.publishedAt,
        ballotHash: poll.ballotHash,
        composition,
      });
      if (!response.ok) {
        setFeedback({
          message:
            "La composizione richiede una nuova verifica della versione candidata.",
          error: true,
        });
        setCandidate(undefined);
        return;
      }
      const responseAfterSave = await publicationRequest({
        action: "validate",
      });
      const validated: Candidate | undefined = responseAfterSave.ok
        ? await responseAfterSave.json()
        : undefined;
      if (validated) setActive(validated.active);
      setCandidate(validated);
      setFeedback(
        validated
          ? { message: "Composizione salvata." }
          : {
              message:
                "Composizione salvata. Verifica di nuovo la versione candidata.",
              error: true,
            },
      );
    } catch {
      setCandidate(undefined);
      setFeedback({
        message:
          "Operazione interrotta. Verifica di nuovo la versione candidata.",
        error: true,
      });
    } finally {
      setBusy(undefined);
    }
  }

  const online =
    candidate && candidate.manifest.publicationId === candidate.expected;
  const pending =
    candidate?.coalitionPolls.filter((poll) => !poll.composition).length ?? 0;
  const candidateStatus = pending
    ? pending === 1
      ? "1 composizione da verificare"
      : pending + " composizioni da verificare"
    : online
      ? "Già online"
      : "Pronta da pubblicare";
  const verifying = busy === "validate";

  return (
    <section
      className={`admin-catalog ${styles.panel}`}
      aria-labelledby="publication-title"
    >
      <header className={`admin-catalog-heading ${styles.header}`}>
        <h2 id="publication-title">Pubblicazione dei dati</h2>
        <button
          ref={verifyButton}
          type="button"
          className="admin-secondary"
          onClick={() => void submit("validate")}
          disabled={Boolean(busy)}
          aria-controls="publication-versions"
        >
          {verifying && (
            <LoaderCircle
              className={styles.spinner}
              size={17}
              aria-hidden="true"
            />
          )}
          {verifying ? "Verifica in corso…" : "Verifica versione"}
        </button>
      </header>
      <div className={tableStyles.tableScroll}>
        <table
          id="publication-versions"
          className={`${tableStyles.table} ${styles.table} ${styles.versions}`}
          aria-busy={verifying}
        >
          <caption className="sr-only">Versioni dei dati</caption>
          <thead>
            <tr>
              <th scope="col">Versione</th>
              <th scope="col">Ultimo sondaggio</th>
              <th scope="col">Stato</th>
            </tr>
          </thead>
          <tbody>
            <PublicationVersionRow
              label="Online"
              version={active}
              status={
                active
                  ? "Pubblicata"
                  : active === null
                    ? "Archivio precedente"
                    : "Da verificare"
              }
              state={active ? "ready" : undefined}
              onCopy={setFeedback}
            />
            {candidate && (
              <PublicationVersionRow
                label="Candidata"
                version={candidate.manifest}
                status={candidateStatus}
                state={pending ? "incomplete" : "ready"}
                onCopy={setFeedback}
              />
            )}
          </tbody>
        </table>
      </div>
      {feedback && (
        <p
          className={feedback.error ? styles.error : styles.feedback}
          role={feedback.error ? "alert" : "status"}
        >
          {feedback.message}
        </p>
      )}
      {candidate && (
        <div className={styles.body}>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.textButton}
              onClick={() => {
                setCandidate(undefined);
                verifyButton.current?.focus();
              }}
              disabled={Boolean(busy)}
            >
              Chiudi confronto
            </button>
            {!online && (
              <button
                type="button"
                className={`admin-primary ${styles.publish}`}
                onClick={() => void submit("publish")}
                disabled={Boolean(busy) || pending > 0}
              >
                {busy === "publish"
                  ? "Pubblicazione in corso…"
                  : "Pubblica versione"}
              </button>
            )}
          </div>
          {candidate.coalitionPolls.length > 0 && (
            <details open={pending > 0}>
              <summary className={styles.disclosure}>
                <span>Composizione delle coalizioni</span>
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <div
                className={`${tableStyles.tableScroll} ${styles.reviewTable}`}
              >
                <table className={`${tableStyles.table} ${styles.table}`}>
                  <caption className="sr-only">
                    Composizione delle coalizioni
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Rilevazione</th>
                      <th scope="col">Stato</th>
                      <th scope="col" className={styles.rowAction}>
                        Azioni
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...candidate.coalitionPolls]
                      .sort(
                        (a, b) =>
                          Number(Boolean(a.composition)) -
                          Number(Boolean(b.composition)),
                      )
                      .map((poll) => (
                        <CoalitionReviewRow
                          key={JSON.stringify([
                            poll.documentId,
                            poll.publishedAt,
                            poll.ballotHash,
                            poll.composition,
                          ])}
                          poll={poll}
                          busy={Boolean(busy)}
                          save={(composition) =>
                            void saveReview(poll, composition)
                          }
                        />
                      ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
          <details>
            <summary className={styles.disclosure}>
              <span>Ripristina una versione precedente</span>
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <form
              className={styles.rollback}
              onSubmit={(event) => {
                event.preventDefault();
                void submit("rollback");
              }}
            >
              <label className={styles.field}>
                Identificativo della versione
                <input
                  value={rollback}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Incolla l’identificativo completo"
                  onChange={(event) => setRollback(event.target.value)}
                />
              </label>
              <button
                type="submit"
                className="admin-secondary"
                disabled={
                  Boolean(busy) ||
                  !/^[a-f0-9]{64}$/.test(rollback.trim()) ||
                  rollback.trim() === candidate.expected
                }
              >
                {busy === "rollback"
                  ? "Ripristino in corso…"
                  : "Ripristina versione"}
              </button>
            </form>
          </details>
        </div>
      )}
    </section>
  );
}
