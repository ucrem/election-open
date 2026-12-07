"use server";

import { z } from "zod";
import { adminAccess, adminClient } from "@/lib/admin-auth";
import { programRecordSchema, programSlug } from "@/lib/program-catalog";
import { programDatabase } from "@/lib/program-catalog-server";

export type EditorialResult = {
  message: string;
  success?: boolean;
  id?: string;
};

const requestSchema = z.object({
  action: z.enum(["save", "verify", "publish", "resolve"]),
  id: programSlug,
  revision: z.coerce.number().int().nonnegative(),
});

export async function editProgram(
  _previous: EditorialResult,
  formData: FormData,
): Promise<EditorialResult> {
  const client = await adminClient();
  const session = await client?.auth.getClaims();
  if (
    !client ||
    !session?.data?.claims?.sub ||
    (await adminAccess(client)) !== "allowed"
  ) {
    return { message: "Accedi con un account amministratore verificato." };
  }
  const input = requestSchema.safeParse({
    action: formData.get("action"),
    id: formData.get("id"),
    revision: formData.get("revision") ?? 0,
  });
  if (!input.success) return { message: "Richiesta non valida." };
  const { action, id, revision } = input.data;
  const database = programDatabase();

  if (action === "resolve") {
    const checkedAt = z.iso
      .datetime({ offset: true })
      .safeParse(formData.get("checkedAt"));
    if (!checkedAt.success)
      return { message: "La data della segnalazione non è valida." };
    const { data, error } = await database.rpc("resolve_program_source", {
      p_id: id,
      p_checked_at: checkedAt.data,
    });
    return error || !data
      ? {
          message:
            "La fonte è stata ricontrollata. Aggiorna la coda e riprova.",
        }
      : { message: "Segnalazione chiusa.", success: true };
  }

  let record = null;
  if (action === "save") {
    const raw = formData.get("record");
    if (typeof raw !== "string" || raw.length > 64_000) {
      return { message: "La scheda è mancante o troppo lunga." };
    }
    let decoded: unknown;
    try {
      decoded = JSON.parse(raw);
    } catch {
      return { message: "La scheda non è leggibile." };
    }
    const result = programRecordSchema.safeParse(decoded);
    if (!result.success) {
      const problem = result.error.issues[0]?.path.join(".");
      return {
        message: `Controlla i dati della scheda${problem ? ` (${problem})` : ""}.`,
      };
    }
    if (result.data.id !== id)
      return { message: "L’identificativo della scheda è cambiato." };
    record = result.data;
  }

  if (action === "verify" && formData.get("checked") !== "on") {
    return {
      message: "Conferma il controllo delle fonti prima di verificare.",
    };
  }
  const { error } = await database.rpc("edit_program_record", {
    p_action: action,
    p_id: id,
    p_revision: revision,
    p_record: record,
  });
  if (error?.code === "40001")
    return {
      message:
        "La scheda è stata aggiornata. Ricarica e apri la versione più recente.",
    };
  if (error?.code === "22023")
    return {
      message: "L’azione non è disponibile per lo stato della revisione.",
    };
  if (error) return { message: "Il database non ha salvato l’operazione." };

  return {
    id,
    success: true,
    message:
      action === "publish"
        ? "Versione pubblicata nel catalogo."
        : action === "verify"
          ? "Scheda verificata. Ora puoi pubblicarla."
          : "Bozza salvata.",
  };
}
