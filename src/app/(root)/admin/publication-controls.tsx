"use client";

import { ChangeEvent, useState } from "react";

type Candidate = {
  expected: string | null;
  manifest: {
    publicationId: string;
    latestPollPublishedAt: string;
    projectionAsOf: string;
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
      const response = await fetch("/admin/api/pubblicazione/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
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
        ),
      });
      if (!response.ok) {
        setCandidate(undefined);
        setStatus(
          "Pubblicazione non modificata. Verifica la versione candidata e riprova.",
        );
        return;
      }
      if (action === "validate") {
        setCandidate(await response.json());
        setStatus("Versione candidata verificata.");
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
            Medie al {candidate.manifest.latestPollPublishedAt} · Proiezione al{" "}
            {candidate.manifest.projectionAsOf}
          </p>
          <button
            type="button"
            className="admin-secondary"
            onClick={() => void submit("publish")}
            disabled={busy}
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
