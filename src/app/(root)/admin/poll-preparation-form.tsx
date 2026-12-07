"use client";

import { Plus, X } from "lucide-react";
import { useRef, useState, useTransition, type FormEvent } from "react";
import type {
  NationalVoteExtraction,
  PollPreparation,
  PollReview,
} from "@/lib/admin-poll-review";
import { partyRegister } from "@/lib/party-register";

const fields = [
  { name: "fieldworkStart", label: "Inizio rilevazione", type: "date" },
  { name: "fieldworkEnd", label: "Fine rilevazione", type: "date" },
  { name: "publishedAt", label: "Data di pubblicazione", type: "date" },
  { name: "sampleSize", label: "Numero di interviste", type: "number" },
  { name: "sourcePage", label: "Pagina del PDF", type: "number" },
  { name: "mode", label: "Metodo di intervista", type: "text" },
] as const;

const feedback: Record<string, string> = {
  invalid:
    "Controlla date e quote. Le intenzioni espresse devono totalizzare 100% entro 0,21 punti.",
  "missing-parties":
    "Per le medie, associa le quote di FdI, PD, M5S e Forza Italia alle rispettive liste.",
  "not-ready":
    "Il deposito è cambiato o i dati sono già stati preparati. Controlla la riga aggiornata.",
};

function percentage(value: string) {
  return Number(value.trim().replace(",", "."));
}

export function PollPreparationForm({
  deposit,
  prepare,
  initial,
}: {
  deposit: PollReview["deposits"][number];
  prepare: (input: PollPreparation) => Promise<void>;
  initial?: Extract<NationalVoteExtraction, { status: "ready" | "incomplete" }>;
}) {
  const poll = initial?.status === "ready" ? initial.poll : undefined;
  const initialResults =
    initial?.status === "incomplete" ? initial.results : poll?.results;
  const initialCount = Math.max(4, initialResults?.length ?? 0);
  const [rows, setRows] = useState(() =>
    Array.from({ length: initialCount }, (_, index) => index),
  );
  const [error, setError] = useState("");
  const nextRow = useRef(initialCount);
  const [pending, startTransition] = useTransition();
  const initialFields = {
    fieldworkStart: poll?.fieldworkStart,
    fieldworkEnd: poll?.fieldworkEnd,
    publishedAt: deposit.publishedAt ?? poll?.publishedAt,
    sampleSize: poll?.sampleSize,
    sourcePage: initial?.sourcePage,
    mode: poll?.mode,
  };
  const initialPolicy =
    initial?.status === "ready" ? initial.averagePolicy : undefined;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? "").trim();
    const share = read("nonExpressedShare");
    setError("");
    startTransition(async () => {
      try {
        await prepare({
          documentId: deposit.documentId,
          pdfSha256: deposit.pdfSha256,
          previousDataVersion: initial?.dataVersion,
          fieldworkStart: read("fieldworkStart"),
          fieldworkEnd: read("fieldworkEnd"),
          publishedAt: read("publishedAt"),
          sampleSize: Number(read("sampleSize")),
          sourcePage: Number(read("sourcePage")),
          mode: read("mode"),
          question: read("question"),
          sampleBasis: read("sampleBasis") as PollPreparation["sampleBasis"],
          nonExpressedShare: share ? percentage(share) : null,
          nonExpressedBase:
            share && read("nonExpressedBase") === "intending-to-vote"
              ? "intending-to-vote"
              : undefined,
          results: rows.map((row) => ({
            label: read(`label-${row}`),
            share: percentage(read(`share-${row}`)),
            partyId: read(`party-${row}`) || undefined,
          })),
          note: read("note") || undefined,
        });
      } catch (failure) {
        setError(
          (failure instanceof Error && feedback[failure.message]) ||
            "Impossibile salvare i dati. Riprova.",
        );
      }
    });
  }

  return (
    <form className="admin-form mt-3" onSubmit={submit}>
      <fieldset disabled={pending} className="grid gap-3">
        <legend className="font-semibold">
          Trascrivi le intenzioni di voto per le politiche nazionali
        </legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {fields.map(({ name, label, type }) => (
            <label key={name}>
              {label}
              <span className="admin-input">
                <input
                  name={name}
                  type={type}
                  min={type === "number" ? 1 : undefined}
                  maxLength={name === "mode" ? 120 : undefined}
                  defaultValue={initialFields[name]}
                  readOnly={name === "publishedAt" && !!deposit.publishedAt}
                  required
                />
              </span>
            </label>
          ))}
        </div>
        <label>
          Quesito riportato nel PDF
          <input
            className="admin-input"
            name="question"
            maxLength={2000}
            defaultValue={initial?.question}
            required
          />
        </label>
        <div className="grid gap-2 sm:grid-cols-3">
          <label>
            Quota senza voto espresso (%)
            <input
              className="admin-input"
              name="nonExpressedShare"
              inputMode="decimal"
              pattern="[0-9]{1,3}([,.][0-9]{1,2})?"
              defaultValue={poll?.nonExpressedShare ?? undefined}
            />
          </label>
          <label>
            Base della quota
            <select
              className="admin-input"
              name="nonExpressedBase"
              defaultValue={poll?.nonExpressedBase ?? ""}
            >
              <option value="">Campione complessivo</option>
              <option value="intending-to-vote">Chi andrebbe a votare</option>
            </select>
          </label>
          <label>
            Campione per la media
            <select
              className="admin-input"
              name="sampleBasis"
              defaultValue={
                initialPolicy === "eligible"
                  ? "independent"
                  : initialPolicy === "excluded"
                    ? "excluded"
                    : "unverified"
              }
            >
              <option value="unverified">Da verificare</option>
              <option value="independent">Campione autonomo verificato</option>
              <option value="excluded">Stima mista o non confrontabile</option>
            </select>
          </label>
        </div>
        <p className="admin-import-meta">
          Per le medie servono un campione autonomo, la quota senza voto
          espresso e l’associazione delle liste principali.
        </p>
        {rows.map((row, index) => (
          <div
            className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_6rem_auto]"
            key={row}
          >
            <label>
              Lista {index + 1} nel PDF
              <input
                className="admin-input"
                name={`label-${row}`}
                maxLength={250}
                defaultValue={initialResults?.[row]?.label}
                required
              />
            </label>
            <label>
              Partito collegato {index + 1}
              <select
                className="admin-input min-w-0"
                name={`party-${row}`}
                defaultValue={initialResults?.[row]?.partyId ?? ""}
              >
                <option value="">Nessuno / altre liste</option>
                {partyRegister.parties.map(({ id, name }) => (
                  <option value={id} key={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Voto {index + 1} (%)
              <input
                className="admin-input"
                name={`share-${row}`}
                inputMode="decimal"
                pattern="[0-9]{1,3}([,.][0-9]{1,2})?"
                defaultValue={initialResults?.[row]?.share ?? undefined}
                required
              />
            </label>
            <button
              type="button"
              className="admin-secondary"
              disabled={rows.length <= 2}
              onClick={() =>
                setRows((current) => current.filter((entry) => entry !== row))
              }
              aria-label={`Rimuovi lista ${index + 1}`}
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="admin-secondary justify-self-start"
          disabled={rows.length >= 100}
          onClick={() => {
            const row = nextRow.current++;
            setRows((current) => [...current, row]);
          }}
        >
          <Plus size={15} aria-hidden="true" /> Aggiungi lista
        </button>
        <label>
          Nota metodologica (facoltativa)
          <input className="admin-input" name="note" maxLength={1000} />
        </label>
        <button className="admin-primary justify-self-start" disabled={pending}>
          {pending ? "Salvataggio…" : "Salva dati da archiviare"}
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
