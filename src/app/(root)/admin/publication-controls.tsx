"use client";

import {
  BadgeCheck,
  ChevronDown,
  CircleAlert,
  Copy,
  Database,
  GitCompareArrows,
  LoaderCircle,
  RotateCcw,
  Upload,
} from "lucide-react";
import { useState } from "react";
import type { CoalitionComposition } from "@/lib/coalition-composition";
import { normalizeLabel } from "@/lib/electoral-lists";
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

function PublicationVersionCard({
  label,
  version,
  candidate,
  onCopy,
}: {
  label: string;
  version: PublicationVersion | null | undefined;
  candidate?: boolean;
  onCopy: (feedback: Feedback) => void;
}) {
  return (
    <div className={candidate ? styles.candidateVersion : styles.version}>
      <div className={styles.versionLabel}>{label}</div>
      {version ? (
        <>
          <p>
            Sondaggi al <PollDate date={version.latestPollPublishedAt} />
          </p>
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
            <code>{version.publicationId.slice(0, 12)}</code>
          </button>
        </>
      ) : (
        <p>Archivio precedente</p>
      )}
    </div>
  );
}

function CoalitionReviewForm({
  poll,
  busy,
  save,
}: {
  poll: CoalitionPoll;
  busy: boolean;
  save: (composition: CoalitionComposition) => void;
}) {
  const available = poll.composition;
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
    <details className={styles.poll}>
      <summary className={styles.disclosure}>
        <span className={styles.pollMeta}>
          <strong>{poll.pollster}</strong>
          <span>
            {poll.commissioner && poll.commissioner + " · "}
            <PollDate date={poll.publishedAt} />
          </span>
        </span>
        <span className={available ? styles.onlineBadge : styles.pendingBadge}>
          {available ? "Verificata" : "Da verificare"}
        </span>
        <ChevronDown className={styles.chevron} size={16} aria-hidden="true" />
      </summary>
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
          <div className={styles.listFields}>
            {poll.labels.map((label, index) => (
              <label className={styles.field} key={label}>
                {label}
                <select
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
                  <option value="">Fuori dalle due coalizioni</option>
                  <option value="centreLeft">Centrosinistra</option>
                  <option value="centreRight">Centrodestra</option>
                </select>
              </label>
            ))}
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
    </details>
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
  const verifying = busy === "validate";

  return (
    <section className={styles.panel} aria-labelledby="publication-title">
      <header className={styles.header}>
        <span className={styles.featureIcon}>
          <Database size={22} aria-hidden="true" />
        </span>
        <div className={styles.heading}>
          <h2 id="publication-title">Pubblicazione dei dati</h2>
          <div className={styles.liveVersion}>
            {active ? (
              <>
                <span className={styles.onlineBadge}>
                  <span className={styles.dot} aria-hidden="true" />
                  Online
                </span>
                <span>
                  Sondaggi al <PollDate date={active.latestPollPublishedAt} />
                </span>
              </>
            ) : active === null ? (
              "Archivio precedente online"
            ) : (
              "Stato della versione online da verificare"
            )}
          </div>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={`${candidate ? "admin-secondary" : "admin-primary"} ${styles.action}`}
            onClick={() => void submit("validate")}
            disabled={Boolean(busy)}
            aria-expanded={Boolean(candidate)}
            aria-controls={candidate ? "publication-candidate" : undefined}
          >
            {verifying ? (
              <LoaderCircle
                className={styles.spinner}
                size={17}
                aria-hidden="true"
              />
            ) : (
              <GitCompareArrows size={17} aria-hidden="true" />
            )}
            {verifying
              ? "Verifica in corso…"
              : candidate
                ? "Verifica di nuovo"
                : "Verifica versione"}
          </button>
          {candidate && (
            <button
              type="button"
              className={styles.textButton}
              onClick={() => setCandidate(undefined)}
              disabled={Boolean(busy)}
              aria-controls="publication-candidate"
            >
              Chiudi dettagli
            </button>
          )}
        </div>
      </header>
      {feedback && (
        <p
          className={feedback.error ? styles.error : styles.feedback}
          role={feedback.error ? "alert" : "status"}
        >
          {feedback.error ? (
            <CircleAlert size={18} aria-hidden="true" />
          ) : (
            <BadgeCheck size={18} aria-hidden="true" />
          )}
          {feedback.message}
        </p>
      )}
      {candidate && (
        <div id="publication-candidate" className={styles.body}>
          <div className={styles.comparison}>
            <PublicationVersionCard
              label="Versione online"
              version={candidate.active}
              onCopy={setFeedback}
            />
            <PublicationVersionCard
              label="Versione candidata"
              version={candidate.manifest}
              candidate
              onCopy={setFeedback}
            />
          </div>
          <div className={styles.decision}>
            <p
              className={pending ? styles.pending : styles.readiness}
              role="status"
            >
              {pending ? (
                <CircleAlert size={18} aria-hidden="true" />
              ) : (
                <BadgeCheck size={18} aria-hidden="true" />
              )}
              {pending
                ? pending === 1
                  ? "1 composizione da verificare per pubblicare"
                  : pending + " composizioni da verificare per pubblicare"
                : online
                  ? "La versione candidata è già online"
                  : "Pronta da pubblicare"}
            </p>
            {!online && (
              <button
                type="button"
                className={`admin-primary ${styles.action} ${styles.publish}`}
                onClick={() => void submit("publish")}
                disabled={Boolean(busy) || pending > 0}
              >
                {busy === "publish" ? (
                  <LoaderCircle
                    className={styles.spinner}
                    size={17}
                    aria-hidden="true"
                  />
                ) : (
                  <Upload size={17} aria-hidden="true" />
                )}
                {busy === "publish"
                  ? "Pubblicazione in corso…"
                  : "Pubblica versione"}
              </button>
            )}
          </div>
          {candidate.coalitionPolls.length > 0 && (
            <details className={styles.details} open={pending > 0}>
              <summary className={styles.disclosure}>
                <span>Composizione delle coalizioni</span>
                <ChevronDown
                  className={styles.chevron}
                  size={16}
                  aria-hidden="true"
                />
              </summary>
              <div className={styles.polls}>
                {[...candidate.coalitionPolls]
                  .sort(
                    (a, b) =>
                      Number(Boolean(a.composition)) -
                      Number(Boolean(b.composition)),
                  )
                  .map((poll) => (
                    <CoalitionReviewForm
                      key={JSON.stringify([
                        poll.documentId,
                        poll.publishedAt,
                        poll.ballotHash,
                        poll.composition,
                      ])}
                      poll={poll}
                      busy={Boolean(busy)}
                      save={(composition) => void saveReview(poll, composition)}
                    />
                  ))}
              </div>
            </details>
          )}
          <details className={styles.details}>
            <summary className={styles.disclosure}>
              <RotateCcw size={16} aria-hidden="true" />
              <span>Ripristina una versione precedente</span>
              <ChevronDown
                className={styles.chevron}
                size={16}
                aria-hidden="true"
              />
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
