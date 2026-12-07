"use server";

import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { z } from "zod";
import { adminAccess, adminClient } from "@/lib/admin-auth";
import { adminConnection } from "@/lib/admin-session";

type Feedback = { error?: string; notice?: string };
type Enrollment = Feedback & {
  factorId?: string;
  qrCode?: string;
  secret?: string;
};

const credentials = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(256),
});

export async function signInAdmin(
  _previous: Feedback,
  form: FormData,
): Promise<Feedback> {
  const parsed = credentials.safeParse({
    email: String(form.get("email") ?? "").trim(),
    password: form.get("password"),
  });
  if (!parsed.success) return { error: "Controlla email e password." };

  const client = await adminClient(true);
  if (!client) return { error: "L’accesso non è configurato." };

  const { error } = await client.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Email o password non valide." };

  if ((await adminAccess(client)) === "denied") {
    await client.auth.signOut({ scope: "local" });
    return { error: "L’account non è autorizzato per quest’area." };
  }

  redirect("/admin/");
}

export async function startAdminEnrollment(): Promise<Enrollment> {
  const client = await adminClient(true);
  if (!client || (await adminAccess(client)) !== "mfa_required") {
    return { error: "Accedi di nuovo per configurare il secondo fattore." };
  }

  const { data: factors, error: listError } =
    await client.auth.mfa.listFactors();
  if (listError || factors.totp.length) {
    return { error: "Ricarica la pagina per verificare il secondo fattore." };
  }

  for (const factor of factors.all) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      const { error } = await client.auth.mfa.unenroll({ factorId: factor.id });
      if (error) return { error: "Riprova tra poco." };
    }
  }

  const { data, error } = await client.auth.mfa.enroll({
    factorType: "totp",
    issuer: "ElectionOpen",
    friendlyName: "ElectionOpen Admin",
  });
  if (error) return { error: "Impossibile configurare il secondo fattore." };

  return {
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
  };
}

export async function verifyAdminCode(
  _previous: Feedback,
  form: FormData,
): Promise<Feedback> {
  const factor = z.uuid().safeParse(form.get("factorId"));
  const code = z
    .string()
    .regex(/^\d{6}$/)
    .safeParse(form.get("code"));
  if (!factor.success || !code.success) {
    return { error: "Inserisci le sei cifre mostrate nell’app." };
  }

  const client = await adminClient(true);
  if (!client || (await adminAccess(client)) !== "mfa_required") {
    return { error: "Accedi di nuovo per verificare il secondo fattore." };
  }

  const { error } = await client.auth.mfa.challengeAndVerify({
    factorId: factor.data,
    code: code.data,
  });
  if (error) return { error: "Codice non valido o scaduto. Riprova." };

  redirect("/admin/");
}

export async function signOutAdmin() {
  const client = await adminClient(true);
  await client?.auth.signOut({ scope: "local" });
  redirect("/admin/");
}

const passwordChange = z.object({
  current: z.string().min(1).max(256),
  password: z
    .string()
    .min(12)
    .max(72)
    .refine((value) => new TextEncoder().encode(value).length <= 72),
  confirmation: z.string(),
});

export async function changeAdminPassword(
  _previous: Feedback,
  form: FormData,
): Promise<Feedback> {
  const parsed = passwordChange.safeParse({
    current: form.get("currentPassword"),
    password: form.get("newPassword"),
    confirmation: form.get("confirmPassword"),
  });
  if (!parsed.success)
    return { error: "Inserisci una nuova password da 12 caratteri a 72 byte." };
  const { current, password, confirmation } = parsed.data;
  if (password !== confirmation)
    return { error: "Le due nuove password non coincidono." };
  if (password === current)
    return { error: "Scegli una password diversa da quella attuale." };

  const client = await adminClient(true);
  const connection = adminConnection();
  if (!client || !connection || (await adminAccess(client)) !== "allowed") {
    return { error: "Accedi come amministratore per modificare la password." };
  }

  const {
    data: { user },
    error: userError,
  } = await client.auth.getUser();
  if (userError || !user?.email)
    return { error: "Non è stato possibile verificare l’account." };

  // Verify the password without replacing the administrator's current MFA session.
  const verifier = createClient(connection.url, connection.key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const confirmationResult = await verifier.auth.signInWithPassword({
    email: user.email,
    password: current,
  });
  if (confirmationResult.error) {
    return {
      error:
        confirmationResult.error.code === "invalid_credentials"
          ? "La password attuale non è corretta."
          : "Verifica della password non riuscita. Riprova tra poco.",
    };
  }
  await verifier.auth.signOut({ scope: "local" });
  if (confirmationResult.data.user.id !== user.id)
    return { error: "Non è stato possibile verificare l’account." };

  const { error } = await client.auth.updateUser({
    current_password: current,
    password,
  });
  return error
    ? { error: "Non è stato possibile aggiornare la password." }
    : { notice: "Password aggiornata." };
}
