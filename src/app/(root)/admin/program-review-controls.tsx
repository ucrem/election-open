"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import type { ProgramRevision, ProgramSignal } from "@/lib/program-catalog";
import { editProgram } from "./program-actions";

export function ProgramReviewControls({
  revision,
  signal,
}: {
  revision?: ProgramRevision;
  signal?: ProgramSignal;
}) {
  const router = useRouter();
  const [state, dispatch, pending] = useActionState(editProgram, {
    message: "",
  });
  useEffect(() => {
    if (state.success) router.refresh();
  }, [router, state]);
  if ((!revision || revision.status === "published") && !signal) return null;

  const action = signal
    ? "resolve"
    : revision?.status === "draft"
      ? "verify"
      : "publish";
  const label = {
    resolve: "Chiudi segnalazione",
    verify: "Segna come verificata",
    publish: "Pubblica versione",
  }[action];
  return (
    <form action={dispatch} className="admin-program-review">
      <input type="hidden" name="action" value={action} />
      <input
        type="hidden"
        name="id"
        value={signal?.id ?? revision?.record.id ?? ""}
      />
      <input type="hidden" name="revision" value={revision?.revision ?? 0} />
      {signal && (
        <input type="hidden" name="checkedAt" value={signal.checkedAt} />
      )}
      {action === "verify" && (
        <label>
          <input name="checked" type="checkbox" required /> Ho verificato testo,
          data e attribuzione nelle fonti originali.
        </label>
      )}
      <button className="admin-secondary" disabled={pending} type="submit">
        {label}
      </button>
      {state.message && <p role="status">{state.message}</p>}
    </form>
  );
}
