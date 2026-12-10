import Link from "next/link";
import {
  Archive,
  ArrowUpRight,
  ChartNoAxesCombined,
  Files,
  LayoutDashboard,
  LogOut,
  Radio,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { adminPollData, pollReviewEnabled } from "@/lib/admin-poll-review";
import { adminPollSources } from "@/lib/admin-poll-sources";
import { activePublication } from "@/lib/site-publication";
import { signOutAdmin } from "./actions";
import { AdminPasswordForm } from "./forms";
import { pollDepositsHref, pollSourcesHref } from "./poll-navigation";
import { AdminPollWorkspace } from "./poll-workspace";
import { PollSources } from "./poll-sources";
import { AdminProgramWorkspace } from "./program-workspace";
import { PublicationControls } from "./publication-controls";
import "./workspace.css";

const navigation = {
  panoramica: { label: "Panoramica", href: "/admin/", icon: LayoutDashboard },
  fonti: { label: "Fonti", href: pollSourcesHref, icon: Radio },
  storico: {
    label: "Storico sondaggi",
    href: "/admin/?sezione=storico",
    icon: Archive,
  },
  programmi: {
    label: "Programmi",
    href: "/admin/?sezione=programmi",
    icon: Files,
  },
  account: {
    label: "Account",
    href: "/admin/?sezione=account",
    icon: UserRound,
  },
} as const;

export type AdminSection = keyof typeof navigation;
export type AdminSourcesView = "rilevazioni" | "depositi";

export function adminSection(
  value: string | string[] | undefined,
): AdminSection {
  if (value === "importazioni") return "fonti";
  return typeof value === "string" && Object.hasOwn(navigation, value)
    ? (value as AdminSection)
    : "panoramica";
}

const localTime = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Rome",
});
export function AdminBrand({ href }: { href: "/admin/" | "/it/" }) {
  return (
    <Link className="brand admin-brand" href={href} aria-label="ElectionOpen">
      <span className="brand-icon">
        <ChartNoAxesCombined size={19} aria-hidden="true" />
      </span>
      <span>
        Election<span className="brand-accent">Open</span>
      </span>
    </Link>
  );
}

function AdminSidebar({
  section,
  email,
}: {
  section: AdminSection;
  email: string;
}) {
  return (
    <aside className="admin-sidebar" aria-label="Area riservata">
      <div className="admin-sidebar-brand">
        <AdminBrand href="/admin/" />
        <span>Area riservata</span>
      </div>
      <nav
        className="admin-sidebar-nav"
        aria-label="Navigazione amministrativa"
      >
        {Object.entries(navigation).map(([id, { label, href, icon: Icon }]) => (
          <Link
            href={href}
            key={id}
            aria-current={section === id ? "page" : undefined}
          >
            <Icon size={18} aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
      <div className="admin-sidebar-footer">
        <Link className="admin-site-link" href="/it/">
          <ArrowUpRight size={17} aria-hidden="true" /> Vai al sito
        </Link>
        <div className="admin-sidebar-user">
          <Link
            href={navigation.account.href}
            className="admin-user-profile"
            aria-label="Apri il tuo account"
          >
            <span className="admin-user-avatar" aria-hidden="true">
              <UserRound size={17} />
            </span>
            <span className="admin-user-identity">
              <strong>Amministratore</strong>
              <span>{email}</span>
            </span>
          </Link>
          <form action={signOutAdmin}>
            <button type="submit" title="Esci" aria-label="Esci">
              <LogOut size={17} aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}

type Profile = {
  email: string;
  lastSignedIn?: string;
  localPasswordOnly: boolean;
  hasTotp?: boolean;
};

function AdminAccount({ profile }: { profile: Profile }) {
  return (
    <div className="admin-account-grid">
      <section className="admin-catalog" aria-labelledby="admin-profile-title">
        <h2 id="admin-profile-title">Profilo</h2>
        <dl className="admin-profile-details">
          <div>
            <dt>Email</dt>
            <dd>{profile.email}</dd>
          </div>
          <div>
            <dt>Ruolo</dt>
            <dd>Amministratore</dd>
          </div>
          {profile.lastSignedIn && (
            <div>
              <dt>Ultimo accesso</dt>
              <dd>
                <time dateTime={profile.lastSignedIn}>
                  {localTime.format(new Date(profile.lastSignedIn))}
                </time>
              </dd>
            </div>
          )}
          <div>
            <dt>Verifica in due passaggi</dt>
            <dd>
              {profile.localPasswordOnly
                ? "Facoltativa in locale"
                : "Obbligatoria"}
            </dd>
            {profile.hasTotp !== undefined && (
              <dd className="admin-account-note">
                {profile.hasTotp
                  ? "App di autenticazione associata"
                  : "Nessuna app di autenticazione associata"}
              </dd>
            )}
          </div>
        </dl>
      </section>
      <section
        className="admin-catalog"
        aria-labelledby="admin-account-security"
      >
        <h2 id="admin-account-security">Cambia password</h2>
        <AdminPasswordForm />
      </section>
    </div>
  );
}

const headings = {
  panoramica: {
    title: "Riepilogo sondaggi",
    description:
      "Dati pubblicati, ultime rilevazioni e bozze in attesa di controllo.",
  },
  storico: {
    title: "Storico sondaggi",
    description:
      "Consulta le rilevazioni pubblicate e risali ai depositi e alle fonti disponibili.",
  },
  account: {
    title: "Il mio account",
    description:
      "Consulta i dati del tuo profilo e aggiorna le credenziali di accesso.",
  },
} satisfies Record<
  Exclude<AdminSection, "fonti" | "programmi">,
  { title: string; description: string }
>;

export async function AdminWorkspace({
  section,
  sourcesView,
  sourceSelection,
  profile,
  programSelection,
  programFilter,
  programSource,
}: {
  section: AdminSection;
  sourcesView: AdminSourcesView;
  sourceSelection?: string;
  profile: Profile;
  programSelection?: string;
  programFilter?: string;
  programSource?: string;
}) {
  const heading =
    section === "fonti" || section === "programmi" ? null : headings[section];
  const showSources = section === "fonti" && sourcesView === "rilevazioni";
  const reviewEnabled = pollReviewEnabled();
  const publication =
    section === "fonti" && reviewEnabled
      ? activePublication()
          .then((active) => active?.manifest ?? null)
          .catch((error: unknown) => {
            console.error("Could not read the active publication", error);
            return undefined;
          })
      : undefined;
  const data =
    section !== "account" &&
    section !== "programmi" &&
    !showSources &&
    reviewEnabled
      ? await adminPollData().catch((error: unknown) => {
          console.error(
            "The local poll dashboard could not read Supabase",
            error,
          );
          return null;
        })
      : null;
  const sources =
    showSources && reviewEnabled
      ? await adminPollSources().catch((error: unknown) => {
          console.error("Could not read the poll source workspace", error);
          return null;
        })
      : null;

  const active = await publication;

  return (
    <div className="admin-shell admin-workspace">
      <a className="skip-link" href="#content">
        Vai al contenuto
      </a>
      <AdminSidebar section={section} email={profile.email} />
      <main
        id="content"
        className={
          section === "fonti" || section === "programmi"
            ? "admin-dashboard admin-dashboard--imports"
            : "admin-dashboard"
        }
        tabIndex={-1}
      >
        {heading && (
          <header className="admin-workspace-heading">
            <p className="admin-context">
              <ShieldCheck size={16} aria-hidden="true" />{" "}
              {navigation[section].label}
            </p>
            <h1>{heading.title}</h1>
            <p>{heading.description}</p>
          </header>
        )}
        {section === "fonti" && reviewEnabled && (
          <PublicationControls
            key={active?.publicationId}
            initialActive={
              active && {
                publicationId: active.publicationId,
                latestPollPublishedAt: active.latestPollPublishedAt,
              }
            }
          />
        )}
        {section === "fonti" && (
          <nav className="admin-source-views" aria-label="Viste di Fonti">
            <Link
              href={pollSourcesHref}
              aria-current={sourcesView === "rilevazioni" ? "page" : undefined}
            >
              Rilevazioni
            </Link>
            <Link
              href={pollDepositsHref}
              aria-current={sourcesView === "depositi" ? "page" : undefined}
            >
              Depositi
            </Link>
          </nav>
        )}
        {section === "account" ? (
          <AdminAccount profile={profile} />
        ) : showSources ? (
          sources ? (
            <PollSources
              key={sourceSelection}
              initial={sources}
              initialSelection={sourceSelection}
            />
          ) : (
            <p className="admin-account-note">
              Fonti dei sondaggi non disponibili nel database.
            </p>
          )
        ) : section === "programmi" ? (
          <AdminProgramWorkspace
            selection={programSelection}
            filter={programFilter}
            source={programSource}
          />
        ) : data ? (
          <AdminPollWorkspace
            key={section}
            section={section === "fonti" ? "depositi" : section}
            initialData={data}
          />
        ) : (
          <p className="admin-account-note">
            Dati dei sondaggi non disponibili nel database locale.
          </p>
        )}
      </main>
    </div>
  );
}
