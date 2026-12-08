import Link from "next/link";
import { FileText, Plus } from "lucide-react";
import { OutboundLink } from "@/components/outbound-link";
import { programStatusCopy } from "@/lib/program-copy";
import { readProgramWorkspace } from "@/lib/program-catalog-server";
import { ProgramEditor } from "./program-editor";
import { ProgramReviewControls } from "./program-review-controls";
import "./programs.css";

const states = {
  draft: "Da verificare",
  verified: "Verificata",
  published: "Pubblicata",
} as const;
const filters = {
  all: "Tutte",
  draft: "Da verificare",
  verified: "Verificate",
  published: "Pubblicate",
} as const;
const time = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "medium",
  timeZone: "Europe/Rome",
});

function workspaceUrl(parameters: Record<string, string>) {
  return (
    "/admin/?" + new URLSearchParams({ sezione: "programmi", ...parameters })
  );
}

export async function AdminProgramWorkspace({
  selection,
  filter,
  source,
}: {
  selection?: string;
  filter?: string;
  source?: string;
}) {
  const data = await readProgramWorkspace().catch((error: unknown) => {
    console.error("Could not read the program catalog workspace", error);
    return null;
  });
  if (!data)
    return (
      <p role="alert">
        Il catalogo non è disponibile. Controlla la migrazione e i dati iniziali
        del database.
      </p>
    );

  const latest = new Map<string, (typeof data.revisions)[number]>();
  for (const revision of data.revisions) {
    if (!latest.has(revision.record.id))
      latest.set(revision.record.id, revision);
  }
  const active =
    filter && Object.hasOwn(filters, filter)
      ? (filter as keyof typeof filters)
      : "all";
  const rows = [...latest.values()]
    .filter((item) => active === "all" || item.status === active)
    .sort(
      (a, b) =>
        Date.parse(b.updatedAt) - Date.parse(a.updatedAt) ||
        a.record.title.it.localeCompare(b.record.title.it, "it"),
    );
  const selected =
    selection !== "new"
      ? ((selection ? latest.get(selection) : undefined) ?? rows[0])
      : undefined;
  const history = selected
    ? data.revisions.filter((item) => item.record.id === selected.record.id)
    : [];
  const origin = source
    ? data.signals.find((item) => item.id === source)
    : undefined;

  return (
    <div className="admin-programs">
      <header className="admin-program-heading">
        <h1>Programmi</h1>
        <Link
          className="admin-secondary"
          href={workspaceUrl({ programma: "new", stato: active })}
        >
          <Plus size={16} aria-hidden="true" /> Nuova scheda
        </Link>
      </header>
      {data.signals.length > 0 && (
        <details className="admin-catalog" open>
          <summary>Fonti da ricontrollare · {data.signals.length}</summary>
          <ul className="admin-program-signals">
            {data.signals.map((signal) => (
              <li key={signal.id}>
                <div>
                  <OutboundLink href={signal.url}>{signal.label}</OutboundLink>
                  <p>{signal.detail}</p>
                </div>
                <Link
                  className="admin-secondary"
                  href={workspaceUrl({ programma: "new", fonte: signal.id })}
                >
                  Crea bozza da fonte
                </Link>
                <ProgramReviewControls signal={signal} />
              </li>
            ))}
          </ul>
        </details>
      )}
      <nav className="admin-program-tabs" aria-label="Stato editoriale">
        {Object.entries(filters).map(([id, label]) => (
          <Link
            className="admin-secondary"
            href={workspaceUrl({ stato: id })}
            key={id}
            aria-current={active === id ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="admin-program-grid">
        <section
          className="admin-catalog admin-program-list"
          aria-label="Schede del catalogo"
        >
          <div className="admin-program-table-heading">
            <strong>Scheda del catalogo</strong>
            <span>{rows.length}</span>
          </div>
          {rows.length ? (
            rows.map((item) => (
              <Link
                href={workspaceUrl({
                  programma: item.record.id,
                  stato: active,
                })}
                key={item.record.id}
                aria-current={
                  selected?.record.id === item.record.id ? "page" : undefined
                }
              >
                <FileText size={17} aria-hidden="true" />
                <span>
                  <strong>{item.record.title.it}</strong>
                  <small>
                    {item.record.actorName} · {states[item.status]}
                  </small>
                </span>
              </Link>
            ))
          ) : (
            <p className="admin-account-note">
              Nessuna scheda in questo stato.
            </p>
          )}
        </section>
        <section
          className="admin-catalog admin-program-detail"
          aria-label={selected ? "Dettaglio della revisione" : "Nuova scheda"}
        >
          {selected ? (
            <>
              <p className="admin-context">
                {states[selected.status]} · Versione {selected.revision}
              </p>
              <h2>{selected.record.title.it}</h2>
              <p className="admin-account-note">
                {selected.record.actorName} ·{" "}
                {programStatusCopy[selected.record.status].it}
              </p>
              <p>{selected.record.summary.it}</p>
              <ul className="admin-program-source-list">
                {selected.record.sources.map((item, index) => (
                  <li key={`${item.url}-${index}`}>
                    <OutboundLink href={item.url}>
                      {item.label}
                      {item.locator ? ` · ${item.locator}` : ""}
                    </OutboundLink>
                  </li>
                ))}
              </ul>
              <ProgramReviewControls
                key={selected.record.id}
                revision={selected}
              />
              <details>
                <summary>Modifica come nuova bozza</summary>
                <ProgramEditor
                  key={`${selected.record.id}-${selected.revision}`}
                  revision={selected}
                />
              </details>
              <details>
                <summary>Cronologia · {history.length}</summary>
                <ol className="admin-program-source-list">
                  {history.map((item) => (
                    <li key={item.revision}>
                      <strong>Versione {item.revision}</strong> ·{" "}
                      {states[item.status]} ·{" "}
                      {time.format(new Date(item.updatedAt))}
                      <details>
                        <summary>Vedi il contenuto</summary>
                        <p>
                          {item.record.title.it} · {item.record.summary.it}
                        </p>
                        <p lang="en">
                          {item.record.title.en} · {item.record.summary.en}
                        </p>
                        <ul className="admin-program-source-list">
                          {item.record.sources.map((evidence, index) => (
                            <li key={`${evidence.url}-${index}`}>
                              <OutboundLink href={evidence.url}>
                                {evidence.label}
                                {evidence.locator
                                  ? ` · ${evidence.locator}`
                                  : ""}
                              </OutboundLink>
                            </li>
                          ))}
                        </ul>
                      </details>
                    </li>
                  ))}
                </ol>
              </details>
            </>
          ) : (
            <>
              <h2>Nuova scheda</h2>
              <ProgramEditor key={origin?.id ?? "new"} signal={origin} />
            </>
          )}
        </section>
      </div>
    </div>
  );
}
