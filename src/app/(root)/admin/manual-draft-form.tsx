"use client";

import { useState, useTransition, type FormEvent } from "react";

const fields = [
  {
    name: "documentId",
    label: "Numero di deposito",
    type: "text",
    maxLength: 15,
    pattern: "[1-9][0-9]{0,14}",
  },
  {
    name: "title",
    label: "Titolo del sondaggio",
    type: "text",
    maxLength: 400,
  },
  { name: "pollster", label: "Istituto", type: "text", maxLength: 200 },
  { name: "commissioner", label: "Committente", type: "text", maxLength: 200 },
  { name: "publishedAt", label: "Data di pubblicazione", type: "date" },
] as const;

const feedback: Record<string, string> = {
  duplicate:
    "Questo deposito è già tra le bozze o tra le rilevazioni pubblicate.",
  invalid: "Controlla i dati del deposito e seleziona il PDF.",
  pdf: "Seleziona un file PDF valido.",
  size: "Il PDF supera il limite di 8 MB.",
};

export function ManualDraftForm({
  addDraft,
}: {
  addDraft: (form: FormData) => Promise<void>;
}) {
  const [state, setState] = useState<{ error?: string; notice?: string }>({});
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setState({});
    startTransition(async () => {
      try {
        await addDraft(fields);
        form.reset();
        setState({ notice: "Bozza creata. La trovi nell’elenco qui sotto." });
      } catch (failure) {
        setState({
          error:
            failure instanceof Error && feedback[failure.message]
              ? feedback[failure.message]
              : "Impossibile creare la bozza. Riprova.",
        });
      }
    });
  }

  return (
    <details className="admin-review-issues">
      <summary>Crea bozza da PDF</summary>
      <form className="admin-form" onSubmit={submit}>
        {fields.map((field) => (
          <label key={field.name}>
            {field.label}
            <span className="admin-input">
              <input
                name={field.name}
                type={field.type}
                inputMode={field.name === "documentId" ? "numeric" : undefined}
                maxLength={"maxLength" in field ? field.maxLength : undefined}
                pattern={"pattern" in field ? field.pattern : undefined}
                required
              />
            </span>
          </label>
        ))}
        <label>
          PDF del deposito, fino a 8 MB
          <span className="admin-input">
            <input
              name="pdf"
              type="file"
              accept="application/pdf,.pdf"
              required
            />
          </span>
        </label>
        <button className="admin-primary" disabled={pending}>
          {pending ? "Salvataggio in corso…" : "Salva bozza locale"}
        </button>
        {state.error && <p role="alert">{state.error}</p>}
        {state.notice && (
          <p className="admin-success" role="status">
            {state.notice}
          </p>
        )}
      </form>
    </details>
  );
}
