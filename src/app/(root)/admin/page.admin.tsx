import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  LockKeyhole,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { adminAccess, adminClient } from "@/lib/admin-auth";
import { adminConnection, localAdminPasswordOnly } from "@/lib/admin-session";
import { signOutAdmin } from "./actions";
import { AdminLoginForm, AdminMfaForm } from "./forms";
import { AdminBrand, adminSection, AdminWorkspace } from "./workspace";
import "./admin.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Area riservata | ElectionOpen",
  description: "Area di amministrazione di ElectionOpen.",
  robots: { index: false, follow: false },
  alternates: null,
  openGraph: null,
  twitter: null,
};

function AdminSignOut() {
  return (
    <form action={signOutAdmin}>
      <button className="admin-secondary">
        <LogOut size={15} aria-hidden="true" /> Esci
      </button>
    </form>
  );
}

function AdminAccessPanel({
  configured,
  needsMfa,
  unauthorized,
  factorId,
}: {
  configured: boolean;
  needsMfa: boolean;
  unauthorized: boolean;
  factorId?: string;
}) {
  return (
    <main id="content" className="admin-container admin-entry">
      <section
        className="admin-intro"
        aria-label="ElectionOpen per chi amministra"
      >
        <p className="admin-context">
          <ShieldCheck size={17} aria-hidden="true" /> Area riservata
        </p>
        <p className="admin-intro-title">
          Gestione <br />
          sondaggi<span>.</span>
        </p>
        <p>
          Lo spazio per consultare le rilevazioni pubblicate e controllare da
          dove arrivano i dati di ElectionOpen.
        </p>
        <ul>
          <li>
            <Check size={17} aria-hidden="true" /> Archivio delle rilevazioni
          </li>
          <li>
            <Check size={17} aria-hidden="true" /> Fonti e aggiornamenti
          </li>
        </ul>
      </section>

      <section className="admin-login-card" aria-labelledby="admin-login-title">
        <div className="admin-card-icon">
          <LockKeyhole size={23} strokeWidth={1.65} aria-hidden="true" />
        </div>
        <h1 id="admin-login-title">
          {needsMfa
            ? "Verifica in due passaggi"
            : unauthorized
              ? "Accesso riservato"
              : "Accedi"}
        </h1>
        <p>
          {needsMfa
            ? "Usa la tua app di autenticazione per confermare l’accesso."
            : unauthorized
              ? "L’account connesso non è autorizzato per quest’area."
              : "Usa il tuo account amministratore ElectionOpen."}
        </p>
        {needsMfa ? (
          <>
            <AdminMfaForm factorId={factorId} />
            <div className="admin-card-signout">
              <AdminSignOut />
            </div>
          </>
        ) : unauthorized ? (
          <div className="admin-card-signout">
            <AdminSignOut />
          </div>
        ) : (
          <AdminLoginForm configured={configured} />
        )}
      </section>
    </main>
  );
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ sezione?: string | string[] }>;
}) {
  const client = await adminClient();
  const session = await client?.auth.getClaims();
  const claims = session?.data?.claims;
  const hasSession = Boolean(claims?.sub);
  const access = client && hasSession ? await adminAccess(client) : "denied";
  const connection = adminConnection();

  if (client && access === "allowed") {
    const section = adminSection((await searchParams).sezione);
    const [account, factors] =
      section === "account"
        ? await Promise.all([
            client.auth.getUser(),
            client.auth.mfa.listFactors(),
          ])
        : [null, null];
    const identity =
      typeof claims?.email === "string"
        ? claims.email
        : "Account amministratore";
    return (
      <AdminWorkspace
        section={section}
        profile={{
          email: account?.data.user?.email ?? identity,
          lastSignedIn: account?.data.user?.last_sign_in_at,
          localPasswordOnly: Boolean(
            connection && localAdminPasswordOnly(connection.url),
          ),
          hasTotp: factors?.data ? factors.data.totp.length > 0 : undefined,
        }}
      />
    );
  }

  const factors =
    access === "mfa_required" ? await client?.auth.mfa.listFactors() : null;

  return (
    <div className="admin-shell">
      <header className="admin-header">
        <div className="admin-container">
          <AdminBrand href="/it/" />
          <Link className="admin-secondary" href="/it/">
            <ArrowLeft size={15} aria-hidden="true" /> Torna al sito
          </Link>
        </div>
      </header>
      <AdminAccessPanel
        configured={Boolean(connection)}
        needsMfa={access === "mfa_required"}
        unauthorized={hasSession && access === "denied"}
        factorId={factors?.data?.totp[0]?.id}
      />
    </div>
  );
}
