"use client";

import { ArrowRight, Eye, EyeOff, KeyRound, Mail } from "lucide-react";
import Image from "next/image";
import { useActionState, useState } from "react";
import {
  changeAdminPassword,
  signInAdmin,
  startAdminEnrollment,
  verifyAdminCode,
} from "./actions";

export function AdminPasswordForm() {
  const [state, action, pending] = useActionState(changeAdminPassword, {});

  return (
    <form action={action} className="admin-form admin-account-form">
      <label htmlFor="admin-current-password">Password attuale</label>
      <div className="admin-input">
        <input
          id="admin-current-password"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          maxLength={256}
          required
        />
      </div>
      <label htmlFor="admin-new-password">Nuova password</label>
      <div className="admin-input">
        <input
          id="admin-new-password"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={72}
          aria-describedby="admin-password-hint"
          required
        />
      </div>
      <p className="admin-field-note" id="admin-password-hint">
        Usa almeno 12 caratteri.
      </p>
      <label htmlFor="admin-confirm-password">Conferma nuova password</label>
      <div className="admin-input">
        <input
          id="admin-confirm-password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={72}
          required
        />
      </div>
      {state.error && <p role="alert">{state.error}</p>}
      {state.notice && (
        <p className="admin-success" role="status">
          {state.notice}
        </p>
      )}
      <button className="admin-primary" disabled={pending}>
        {pending ? "Salvataggio in corso…" : "Salva nuova password"}
      </button>
    </form>
  );
}

export function AdminLoginForm({ configured }: { configured: boolean }) {
  const [state, action, pending] = useActionState(signInAdmin, {});
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={action} className="admin-form">
      <label htmlFor="admin-email">Email</label>
      <div className="admin-input">
        <Mail size={17} aria-hidden="true" />
        <input
          id="admin-email"
          name="email"
          type="email"
          placeholder="nome@esempio.it"
          autoComplete="username"
          maxLength={254}
          required
        />
      </div>
      <label htmlFor="admin-password">Password</label>
      <div className="admin-input">
        <KeyRound size={17} aria-hidden="true" />
        <input
          id="admin-password"
          name="password"
          type={showPassword ? "text" : "password"}
          placeholder="Inserisci la password"
          autoComplete="current-password"
          maxLength={256}
          required
        />
        <button
          type="button"
          className="admin-password-toggle"
          aria-label={showPassword ? "Nascondi password" : "Mostra password"}
          onClick={() => setShowPassword(!showPassword)}
        >
          {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
      {!configured && <p role="status">L’accesso non è configurato.</p>}
      {state.error && <p role="alert">{state.error}</p>}
      <button className="admin-primary" disabled={pending || !configured}>
        {pending ? "Accesso in corso…" : "Accedi"}
        <ArrowRight size={17} aria-hidden="true" />
      </button>
    </form>
  );
}

export function AdminMfaForm({ factorId }: { factorId?: string }) {
  const [enrollment, enroll, enrolling] = useActionState(
    startAdminEnrollment,
    {},
  );
  const [verification, verify, verifying] = useActionState(verifyAdminCode, {});
  const activeFactor = factorId ?? enrollment.factorId;

  if (!activeFactor) {
    return (
      <form action={enroll} className="admin-form">
        {enrollment.error && <p role="alert">{enrollment.error}</p>}
        <button className="admin-primary" disabled={enrolling}>
          {enrolling ? "Preparazione in corso…" : "Configura la 2FA"}
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </form>
    );
  }

  return (
    <form action={verify} className="admin-form">
      {enrollment.qrCode && (
        <div className="admin-enrollment">
          <p>Scansiona il codice QR con la tua app di autenticazione.</p>
          <Image
            src={
              enrollment.qrCode.startsWith("data:image/svg+xml")
                ? enrollment.qrCode
                : `data:image/svg+xml,${encodeURIComponent(enrollment.qrCode)}`
            }
            alt="Codice QR per configurare il secondo fattore"
            width={166}
            height={166}
            unoptimized
          />
          <details>
            <summary>Mostra chiave per configurazione manuale</summary>
            <code>{enrollment.secret}</code>
          </details>
        </div>
      )}
      <input type="hidden" name="factorId" value={activeFactor} />
      <label htmlFor="admin-totp">Codice a sei cifre</label>
      <div className="admin-input">
        <KeyRound size={17} aria-hidden="true" />
        <input
          id="admin-totp"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
        />
      </div>
      {verification.error && <p role="alert">{verification.error}</p>}
      <button className="admin-primary" disabled={verifying}>
        {verifying ? "Verifica in corso…" : "Verifica codice"}
        <ArrowRight size={17} aria-hidden="true" />
      </button>
    </form>
  );
}
