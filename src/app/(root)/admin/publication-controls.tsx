"use client";

import { type ChangeEvent, useState } from "react";
import type { CoalitionComposition } from "@/lib/coalition-composition";
import { normalizeLabel } from "@/lib/electoral-lists";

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
    <details className="admin-account-note">
      <summary>
        {poll.pollster} · {poll.commissioner} · {poll.publishedAt} ·{" "}
        {available ? "Verificata" : "Da verificare"}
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
        <fieldset disabled={busy} className="admin-coalition-review">
          <legend>Composizione documentata delle coalizioni</legend>
          <label>
            Fonte della composizione
            <input
              type="url"
              required
              pattern="https://.+"
              value={source}
              onChange={(event) => setSource(event.target.value)}
            />
          </label>
          {poll.labels.map((label, index) => (
            <label key={label}>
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
          <button
            type="submit"
            className="admin-secondary"
            disabled={
              !positions.includes("centreLeft") ||
              !positions.includes("centreRight")
            }
          >
            Salva composizione verificata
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

type Candidate = {
  expected: string | null;
  coalitionPolls: CoalitionPoll[];
  manifest: {
    publicationId: string;
    latestPollPublishedAt: string;
  };
};

export function PublicationControls() {
  const [candidate, setCandidate] = useState<Candidate>();
  const [rollback, setRollback] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function submit(action: "validate" | "publish" | "rollback") {
    setBusy(true);
    setStatus("");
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
        setCandidate(undefined);
        setStatus(
          "Pubblicazione non modificata. Verifica la versione candidata e riprova.",
        );
        return;
      }
      if (action === "validate") {
        const validated: Candidate = await response.json();
        setCandidate(validated);
        setStatus(
          validated.coalitionPolls.some((poll) => !poll.composition)
            ? "Completa le composizioni delle coalizioni prima di pubblicare."
            : "Versione candidata verificata.",
        );
      } else {
        setCandidate(undefined);
        setStatus(
          action === "publish"
            ? "Versione pubblicata."
            : "Versione precedente ripristinata.",
        );
      }
    } catch {
      setCandidate(undefined);
      setStatus(
        "Verifica non riuscita. Ricarica lo stato prima di proseguire.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveReview(
    poll: CoalitionPoll,
    composition: CoalitionComposition,
  ) {
    setBusy(true);
    setStatus("");
    try {
      const response = await publicationRequest({
        action: "review-coalition",
        documentId: poll.documentId,
        publishedAt: poll.publishedAt,
        ballotHash: poll.ballotHash,
        composition,
      });
      if (!response.ok) {
        setStatus(
          "La composizione richiede una nuova verifica della versione candidata.",
        );
        setCandidate(undefined);
        return;
      }
      const validated = await publicationRequest({ action: "validate" });
      setCandidate(validated.ok ? await validated.json() : undefined);
      setStatus(
        validated.ok
          ? "Composizione salvata e versione candidata aggiornata."
          : "Composizione salvata. Verifica di nuovo la versione candidata.",
      );
    } catch {
      setCandidate(undefined);
      setStatus(
        "Operazione interrotta. Verifica la versione candidata per controllare lo stato.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="admin-account-note">
      <summary>Pubblicazione dei dati</summary>
      <p>
        Verifica la versione candidata prima di pubblicare o ripristinare i
        dati.
      </p>
      <button
        type="button"
        className="admin-secondary"
        onClick={() => void submit("validate")}
        disabled={busy}
      >
        Verifica versione
      </button>
      {candidate && (
        <>
          <p>
            Versione pubblica{" "}
            <code>{candidate.expected ?? "Archivio precedente"}</code>
          </p>
          <p>
            Candidata <code>{candidate.manifest.publicationId}</code>
          </p>
          <p>
            Sondaggi nazionali al {candidate.manifest.latestPollPublishedAt}
          </p>
          <details className="admin-account-note">
            <summary>Composizione delle coalizioni</summary>
            {candidate.coalitionPolls.map((poll) => (
              <CoalitionReviewForm
                key={JSON.stringify([
                  candidate.manifest.publicationId,
                  poll.documentId,
                ])}
                poll={poll}
                busy={busy}
                save={(composition) => void saveReview(poll, composition)}
              />
            ))}
          </details>
          <button
            type="button"
            className="admin-secondary"
            onClick={() => void submit("publish")}
            disabled={
              busy || candidate.coalitionPolls.some((poll) => !poll.composition)
            }
          >
            Pubblica questa versione
          </button>
          <p>
            <label>
              Versione da ripristinare{" "}
              <input
                value={rollback}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  setRollback(event.target.value)
                }
              />
            </label>
          </p>
          <button
            type="button"
            className="admin-secondary"
            disabled={busy || !/^[a-f0-9]{64}$/.test(rollback.trim())}
            onClick={() => void submit("rollback")}
          >
            Ripristina versione
          </button>
        </>
      )}
      <p role="status">{status}</p>
    </details>
  );
}
