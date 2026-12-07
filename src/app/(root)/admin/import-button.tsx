"use client";

import { RefreshCw } from "lucide-react";
import { useActionState } from "react";

type ImportState = { notice?: string; error?: string };

export function ImportPollsButton({
  importPolls,
}: {
  importPolls: () => Promise<string>;
}) {
  const [state, action, pending] = useActionState(
    async (): Promise<ImportState> => {
      try {
        return { notice: await importPolls() };
      } catch (error) {
        if (error instanceof Error && error.message === "unauthorized") {
          return {
            error: "Accedi come amministratore per importare i sondaggi.",
          };
        }
        return {
          error:
            "Importazione interrotta. Puoi riprovare dall’archivio ufficiale.",
        };
      }
    },
    {},
  );

  return (
    <form action={action} className="admin-review-form">
      <button className="admin-primary" disabled={pending}>
        <RefreshCw size={17} aria-hidden="true" />
        {pending ? "Controllo dell’archivio in corso…" : "Cerca nuovi depositi"}
      </button>
      <p role="status">
        {pending
          ? "Apertura dei depositi ufficiali. Il controllo può richiedere più di un minuto."
          : state.notice}
      </p>
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
