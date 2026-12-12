"use client";

import { AlertCircle, RefreshCw, X } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { OutboundLink } from "@/components/outbound-link";
import type { PollSourcesWorkspace } from "@/lib/admin-poll-sources";
import type {
  PollAcquisitionReport,
  PollDiscoveryOutcome,
} from "@/lib/poll-acquisition-status";
import catalog from "../../../../data/it/poll-source-catalog.json";
import {
  pollDepositHref,
  pollDepositPdfHref,
  pollDepositsHref,
} from "./poll-navigation";
import { PollDetailsButton, PollDrawer } from "./poll-drawer";
import styles from "./poll-table.module.css";

const endpoint = "/admin/api/fonti/";
const archiveUrl = "https://www.sondaggipoliticoelettorali.it/";
const channels = new Map(
  catalog.channels.map((channel) => [channel.id, channel]),
);
const series = new Map(catalog.series.map((item) => [item.id, item]));
const institutes = [
  ...new Set(catalog.series.map(({ institute }) => institute)),
].sort((left, right) => left.localeCompare(right, "it"));
const localDate = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "long",
  timeZone: "UTC",
});
const localTime = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Rome",
});
const shortDate = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "short",
  timeZone: "UTC",
});
const shortTime = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Europe/Rome",
});
const percent = new Intl.NumberFormat("it-IT", {
  style: "percent",
  maximumFractionDigits: 1,
});
const number = new Intl.NumberFormat("it-IT", { useGrouping: "always" });
const italianList = new Intl.ListFormat("it-IT");
type SurveyWave = PollSourcesWorkspace["waves"][number];
const validationLabels = {
  approved: "Validata",
  archived: "Già in archivio",
  ready: "Da validare",
  incomplete: "Dati incompleti",
  scenario: "Solo scenari",
} as const;

function ballot({ publications, validationSource }: SurveyWave) {
  return (
    publications.find(({ source }) => source === validationSource) ??
    publications.find(({ transcription }) => transcription === "verified") ??
    publications.find(({ results }) => results) ??
    publications[0]
  );
}

function waveKey({ series, surveyDate }: SurveyWave) {
  return `${series}:${surveyDate}`;
}

function validationState(wave: SurveyWave) {
  if (wave.validatedAt) return "approved";
  if (wave.deposits.length === 1 && wave.deposits[0].published)
    return "archived";
  if (
    wave.publications.every(
      ({ source }) => channels.get(source)?.scenario === true,
    )
  )
    return "scenario";
  return wave.validationKey ? "ready" : "incomplete";
}

function missingData(wave: SurveyWave) {
  const publication = ballot(wave);
  if (publication.verificationNote) return publication.verificationNote;
  const missing = [];
  if (!publication.results?.length || publication.transcription === "partial")
    missing.push("quote complete");
  if (
    !publication.fieldworkStart ||
    publication.fieldworkEnd !== wave.surveyDate
  )
    missing.push("date delle interviste");
  if (!publication.publishedAt && !publication.publishedOn)
    missing.push("data di pubblicazione");
  if (!publication.sampleSize) missing.push("campione");
  if (!publication.mode) missing.push("metodo");
  return missing.length
    ? `Per validare servono ${italianList.format(missing)}.`
    : "Le quote o le date della fonte richiedono un controllo.";
}

function checkNotice(outcome: PollDiscoveryOutcome, failed = false) {
  const { direct, deposits } = outcome;
  if (
    failed ||
    direct?.acquisition === "partial" ||
    deposits?.acquisition === "partial"
  )
    return "Scansione parziale. Consulta gli esiti e le fonti da ricontrollare.";
  if (!direct || !deposits)
    return "Esito della scansione non disponibile per tutte le fonti.";
  if (direct.newWaves === null || deposits.newWaves === null)
    return "Scansione completata. Conteggio delle nuove rilevazioni non disponibile.";
  return direct.newWaves || deposits.newWaves
    ? "Scansione completata. Nuove rilevazioni o depositi in revisione."
    : "Scansione completata senza nuove rilevazioni.";
}

async function waitForCheck(response: Response, withOutcome = false) {
  const { runId } = await response.json();
  for (const delay of [4, 8, 12, 20, 30, 45, 45, 60, 60, 60]) {
    await new Promise((resolve) => setTimeout(resolve, delay * 1000));
    const status = await fetch(
      `${endpoint}?run=${runId}${withOutcome ? "&outcome=1" : ""}`,
      {
        cache: "no-store",
      },
    );
    if (!status.ok) continue;
    const result = await status.json();
    if (result.state === "success" || result.state === "failed")
      return result as {
        state: "success" | "failed";
        outcome?: PollDiscoveryOutcome;
      };
  }
  return { state: "pending" as const, outcome: undefined };
}

const issueLabels = {
  unreachable: "Fonte non raggiungibile",
  acquisition: "Errore di acquisizione",
  parsing: "Errore di parsing o estrazione",
  saving: "Errore di salvataggio",
  coverage: "Copertura limitata",
};

function AcquisitionReport({
  label,
  report,
}: {
  label: string;
  report?: PollAcquisitionReport;
}) {
  if (!report)
    return <p className={styles.notice}>{label} · Esito non disponibile</p>;
  const counters = [
    report.newWaves === null
      ? "nuovi non determinabili"
      : `${report.newWaves} nuovi`,
    report.alreadyPresent === undefined
      ? null
      : `${report.alreadyPresent} già presenti`,
    report.discarded === undefined ? null : `${report.discarded} scartati`,
    report.updated ? `${report.updated} aggiornati` : null,
  ].filter(Boolean);
  return (
    <div className={styles.notice}>
      <p>
        {label} · {counters.join(" · ")}
      </p>
      {!!report.issues?.length && (
        <details>
          <summary>{report.issues.length} problemi rilevati</summary>
          <ul>
            {report.issues.map(({ source, stage, detail }, index) => (
              <li key={`${source}-${stage}-${index}`}>
                {channels.get(source)?.name ?? label} · {issueLabels[stage]} ·{" "}
                {detail}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function DateValue({
  value,
  withTime = false,
  compact = false,
}: {
  value: string;
  withTime?: boolean;
  compact?: boolean;
}) {
  const format = withTime
    ? compact
      ? shortTime
      : localTime
    : compact
      ? shortDate
      : localDate;
  return <time dateTime={value}>{format.format(new Date(value))}</time>;
}

export function PollSources({
  initial,
  initialSelection,
}: {
  initial: PollSourcesWorkspace;
  initialSelection?: string;
}) {
  const [data, setData] = useState(initial);
  const [outcome, setOutcome] = useState<PollDiscoveryOutcome>();
  const [institute, setInstitute] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(
    initialSelection ?? null,
  );
  const selected = data.waves.find((wave) => waveKey(wave) === selectedKey);
  const visibleWaves = data.waves.filter(
    (wave) => !institute || series.get(wave.series)?.institute === institute,
  );
  const emptySeries = catalog.series.filter(
    (item) =>
      (!institute || item.institute === institute) &&
      !data.waves.some((wave) => wave.series === item.id),
  );
  const [notice, check, pending] = useActionState(async () => {
    setOutcome(undefined);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        cache: "no-store",
      });
      if (!response.ok) return "Il controllo delle fonti non è stato avviato.";
      if (response.status !== 202) {
        const next: PollSourcesWorkspace & { outcome?: PollDiscoveryOutcome } =
          await response.json();
        setData(next);
        setOutcome(next.outcome ?? {});
        return checkNotice(next.outcome ?? {});
      }
      const { state, outcome } = await waitForCheck(response, true);
      if (state === "pending")
        return "Ricerca ancora in corso. Aggiorna la pagina tra poco.";
      setOutcome(outcome ?? {});
      const refreshed = await fetch(endpoint, { cache: "no-store" });
      if (refreshed.ok) {
        const next: PollSourcesWorkspace = await refreshed.json();
        setData(next);
      }
      const message = checkNotice(outcome ?? {}, state === "failed");
      return refreshed.ok
        ? message
        : `${message} Impossibile aggiornare la lista dal database.`;
    } catch {
      return "Il controllo si è interrotto. Riprova.";
    }
  }, "");

  return (
    <div className={styles.workspace}>
      <section className="admin-catalog" aria-labelledby="poll-source-heading">
        <div className={"admin-catalog-heading " + styles.toolbar}>
          <h1 id="poll-source-heading">Fonti dei sondaggi</h1>
          <form action={check}>
            <button className="admin-primary" disabled={pending}>
              <RefreshCw size={17} aria-hidden="true" />
              {pending ? "Ricerca in corso…" : "Cerca nuovi sondaggi"}
            </button>
          </form>
        </div>
        <p className={styles.notice} role="status">
          {pending
            ? "Ricerca di nuove pubblicazioni sulle fonti monitorate e di nuovi depositi ufficiali."
            : notice}
        </p>
        {outcome && !pending && (
          <>
            <AcquisitionReport
              label="Pubblicazioni delle fonti"
              report={outcome.direct}
            />
            <AcquisitionReport label="Depositi PCM" report={outcome.deposits} />
          </>
        )}
        {!!data.archive.newDepositIds?.length && (
          <p className={styles.notice}>
            Depositi trovati nell’ultimo controllo{" "}
            {data.archive.newDepositIds.slice(0, 5).map((id, index) => (
              <span key={id}>
                {index > 0 && ", "}
                <a className="law-link" href={pollDepositHref(id)}>
                  n. {id}
                </a>
              </span>
            ))}
            {data.archive.newDepositIds.length > 5 && (
              <>
                {" · "}
                <a className="law-link" href={pollDepositsHref}>
                  Tutti i depositi
                </a>
              </>
            )}
          </p>
        )}
        <div className={styles.tableToolbar}>
          <div className={styles.instituteFilter}>
            <label htmlFor="poll-source-institute">Istituto</label>
            <select
              id="poll-source-institute"
              value={institute}
              onChange={(event) => setInstitute(event.target.value)}
            >
              <option value="">Tutti gli istituti</option>
              {institutes.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </div>
          <p className={styles.archiveSummary}>
            <OutboundLink href={archiveUrl}>
              Archivio della Presidenza
            </OutboundLink>
            {data.archive.checkedAt && (
              <>
                {" "}
                · Verifica{" "}
                <DateValue value={data.archive.checkedAt} withTime compact />
              </>
            )}
            {data.archive.complete === false && <> · Controllo parziale</>}
            {data.archive.latestDepositOn && (
              <>
                {" "}
                · Ultimo deposito{" "}
                <DateValue value={data.archive.latestDepositOn} compact />
              </>
            )}
          </p>
        </div>
        <div
          className={styles.tableScroll}
          role="region"
          aria-label="Rilevazioni e istituti monitorati"
          tabIndex={0}
        >
          <table className={`${styles.table} ${styles.surveyTable}`}>
            <caption className="sr-only">
              Rilevazioni e istituti monitorati
            </caption>
            <thead>
              <tr>
                <th scope="col">Data</th>
                <th scope="col">Istituto</th>
                <th scope="col">Validazione</th>
                <th scope="col">Serie</th>
                <th scope="col">Fonti</th>
                <th scope="col">Verifica fonti</th>
                <th scope="col" className={styles.numericCell}>
                  Risultati acquisiti
                </th>
                <th scope="col">Deposito</th>
                <th scope="col" className={styles.optionCell}>
                  Opzioni
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleWaves.map((wave) => {
                const { surveyDate, deposits } = wave;
                const identity = series.get(wave.series);
                const values = ballot(wave);
                const published = wave.archivedPoll ?? wave.approvedPoll;
                const results = published?.results ?? values.results;
                const state = validationState(wave);
                const label = `${identity?.institute ?? wave.series} del ${localDate.format(new Date(surveyDate))}`;
                const reason =
                  state === "incomplete"
                    ? missingData(wave)
                    : validationLabels[state];
                const open = () => setSelectedKey(waveKey(wave));
                return (
                  <tr className={styles.surveyRow} key={waveKey(wave)}>
                    <td className={styles.dateCell}>
                      <DateValue value={surveyDate} compact />
                    </td>
                    <th scope="row">{identity?.institute ?? wave.series}</th>
                    <td>
                      <span
                        className={styles.status}
                        data-state={state}
                        title={reason}
                      >
                        {validationLabels[state]}
                      </span>
                    </td>
                    <td>{identity?.edition}</td>
                    <SourceCells
                      data={data}
                      seriesId={wave.series}
                      wave={wave}
                    />
                    <td className={styles.numericCell}>
                      {values.scenarioComparison ? (
                        "2 scenari"
                      ) : results?.length ? (
                        `${results.length} ${results.length === 1 ? "voce" : "voci"}${!published && values.transcription === "partial" ? " (parziale)" : ""}`
                      ) : (
                        <span className={styles.muted}>—</span>
                      )}
                    </td>
                    <td>
                      <DepositStatus
                        deposits={deposits}
                        validated={state === "approved"}
                      />
                    </td>
                    <td className={styles.optionCell}>
                      <div className={styles.rowActions}>
                        <PollDetailsButton
                          label={`Apri rilevazione ${label}`}
                          panel="poll-source-detail"
                          onClick={open}
                        />
                        {state === "ready" && (
                          <button
                            className={`admin-secondary ${styles.primaryAction}`}
                            type="button"
                            aria-label={`Valida rilevazione ${label}`}
                            aria-haspopup="dialog"
                            aria-controls="poll-source-detail"
                            onClick={open}
                          >
                            Valida
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {emptySeries.map((item) => (
                <tr className={styles.surveyRow} key={item.id}>
                  <td className={styles.muted}>—</td>
                  <th scope="row">{item.institute}</th>
                  <td className={styles.muted}>Nessuna rilevazione</td>
                  <td>{item.edition}</td>
                  <SourceCells data={data} seriesId={item.id} />
                  <td className={`${styles.muted} ${styles.numericCell}`}>—</td>
                  <td className={styles.muted}>—</td>
                  <td className={`${styles.optionCell} ${styles.muted}`}>—</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <SurveyDialog
        wave={selected}
        historicalCheck={
          selectedKey ? data.historicalChecks[selectedKey] : undefined
        }
        onUpdate={(next, wave) => {
          setData(next);
          if (wave) setSelectedKey(waveKey(wave));
        }}
        onClose={() => setSelectedKey(null)}
      />
    </div>
  );
}

function SourceCells({
  data,
  seriesId,
  wave,
}: {
  data: PollSourcesWorkspace;
  seriesId: string;
  wave?: SurveyWave;
}) {
  const monitored = catalog.channels.filter(
    (channel) => channel.series === seriesId,
  );
  const recorded = new Map(
    wave?.publications.map((item) => [item.source, item]),
  );
  const checks = monitored.flatMap(({ id, name }) => {
    const check = data.checks.find(({ source }) => source === id);
    return check ? [{ name, ...check }] : [];
  });
  const last = checks.toSorted(
    (a, b) => Date.parse(b.checkedAt) - Date.parse(a.checkedAt),
  )[0];
  const errors = checks.flatMap(({ name, error }) =>
    error ? [`${name} · ${error}`] : [],
  );
  return (
    <>
      <td>
        <ul className={styles.inlineList}>
          {monitored.map(({ id, name, url, role }) => {
            const publication = recorded.get(id);
            return (
              <li key={id}>
                <OutboundLink
                  href={publication?.url ?? url}
                  title={
                    publication
                      ? publication.title
                      : `${role} · Canale monitorato`
                  }
                >
                  {name}
                </OutboundLink>
              </li>
            );
          })}
        </ul>
      </td>
      <td className={styles.dateCell}>
        {last ? (
          <span className={styles.checkTime}>
            <DateValue value={last.checkedAt} withTime compact />
            {errors.length > 0 && (
              <span className={styles.checkError} title={errors.join("\n")}>
                <AlertCircle size={14} aria-hidden="true" />
                <span className="sr-only">{errors.join(". ")}</span>
              </span>
            )}
          </span>
        ) : (
          <span className={styles.muted}>Da verificare</span>
        )}
      </td>
    </>
  );
}

function DepositStatus({
  deposits,
  validated,
}: {
  deposits: SurveyWave["deposits"];
  validated: boolean;
}) {
  if (deposits.length === 0)
    return <span className={styles.muted}>In attesa</span>;
  return (
    <ul
      className={styles.inlineList}
      aria-label={deposits.length > 1 ? "Più corrispondenze" : undefined}
    >
      {deposits.map(({ id, published }) => (
        <li key={id}>
          {published ? (
            <span title="Pubblicato in ElectionOpen">n. {id}</span>
          ) : (
            <a href={pollDepositHref(id)}>
              n. {id} ·{" "}
              {validated && deposits.length === 1
                ? "PDF collegato"
                : "In revisione"}
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

function SurveyDialog({
  wave,
  historicalCheck,
  onUpdate,
  onClose,
}: {
  wave?: SurveyWave;
  historicalCheck?: PollSourcesWorkspace["historicalChecks"][string];
  onUpdate: (data: PollSourcesWorkspace, wave?: SurveyWave) => void;
  onClose: () => void;
}) {
  return (
    <PollDrawer
      id="poll-source-detail"
      titleId="poll-source-ballot-heading"
      open={Boolean(wave)}
      onClose={onClose}
    >
      {wave && (
        <SurveyBallot
          key={waveKey(wave)}
          wave={wave}
          historicalCheck={historicalCheck}
          onUpdate={onUpdate}
          onDismiss={onClose}
        />
      )}
    </PollDrawer>
  );
}

function SurveyBallot({
  wave,
  historicalCheck,
  onUpdate,
  onDismiss,
}: {
  wave: SurveyWave;
  historicalCheck?: PollSourcesWorkspace["historicalChecks"][string];
  onUpdate: (data: PollSourcesWorkspace, wave?: SurveyWave) => void;
  onDismiss: () => void;
}) {
  const [view, setView] = useState<"quotes" | "sources">("quotes");
  const content = useRef<HTMLDivElement>(null);
  const values = ballot(wave);
  const methodology = wave.archivedPoll ?? wave.approvedPoll ?? values;
  const identity = series.get(wave.series);
  const state = validationState(wave);
  const sortedResults = (methodology.results ?? []).toSorted(
    (left, right) => right.share - left.share,
  );
  const [notice, validate, validating] = useActionState(async () => {
    try {
      const { series, surveyDate, validationKey } = wave;
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ series, surveyDate, validationKey }),
      });
      if (response.status === 409) {
        const current = await fetch(endpoint, { cache: "no-store" });
        if (current.ok) onUpdate(await current.json());
        return "I dati della rilevazione sono cambiati. Ricontrolla le quote.";
      }
      if (!response.ok) return "Impossibile validare la rilevazione.";
      onUpdate(await response.json());
      return "";
    } catch {
      return "Impossibile validare la rilevazione.";
    }
  }, "");
  const [revocationNotice, revoke, revoking] = useActionState(
    async (_previous: string, form: FormData) => {
      try {
        const { series, surveyDate, validatedAt } = wave;
        const response = await fetch(endpoint, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            series,
            surveyDate,
            validatedAt,
            reason: form.get("reason"),
          }),
        });
        if (response.status === 409) {
          const current = await fetch(endpoint, { cache: "no-store" });
          if (current.ok) onUpdate(await current.json());
          return "La validazione è cambiata. Verifica lo stato aggiornato.";
        }
        if (!response.ok) return "Impossibile revocare la validazione.";
        onUpdate(await response.json());
        return "Validazione revocata.";
      } catch {
        return "Impossibile revocare la validazione.";
      }
    },
    "",
  );
  const [lookupNotice, lookup, lookingUp] = useActionState(async () => {
    try {
      const { series, surveyDate } = wave;
      const response = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ series, surveyDate }),
      });
      if (!response.ok)
        return "Impossibile completare la ricerca del deposito.";
      const findWave = (data: PollSourcesWorkspace) =>
        data.waves.find(
          (item) =>
            item.series === series &&
            item.publications.some(
              (publication) => publication.url === values.url,
            ),
        );
      if (response.status !== 202) {
        const next: PollSourcesWorkspace = await response.json();
        onUpdate(next, findWave(next));
        return "";
      }

      const { state } = await waitForCheck(response);
      if (state === "pending")
        return "Ricerca ancora in corso. Aggiorna la pagina tra poco.";
      if (state === "failed")
        return "La ricerca del deposito è terminata con un errore.";
      const refreshed = await fetch(endpoint, { cache: "no-store" });
      if (!refreshed.ok) return "Aggiorna la pagina per vedere l’esito.";
      const next: PollSourcesWorkspace = await refreshed.json();
      onUpdate(next, findWave(next));
      return "";
    } catch {
      return "Impossibile completare la ricerca del deposito.";
    }
  }, "");

  return (
    <>
      <header className={styles.drawerHeader}>
        <div className={styles.drawerHeading}>
          <div>
            <p className={styles.meta}>
              {identity?.institute} · {identity?.edition}
            </p>
            <h2 id="poll-source-ballot-heading">
              <DateValue value={wave.surveyDate} />
            </h2>
          </div>
          <button
            type="button"
            className={`admin-secondary ${styles.close}`}
            aria-label="Chiudi rilevazione"
            onClick={onDismiss}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div
          className={styles.views}
          role="group"
          aria-label="Dettagli della rilevazione"
        >
          <button
            type="button"
            aria-pressed={view === "quotes"}
            onClick={() => {
              setView("quotes");
              content.current?.scrollTo(0, 0);
            }}
          >
            {values.scenarioComparison
              ? "Scenari di voto"
              : "Intenzioni di voto"}
          </button>
          <button
            type="button"
            aria-pressed={view === "sources"}
            onClick={() => {
              setView("sources");
              content.current?.scrollTo(0, 0);
            }}
          >
            Scheda e fonti
          </button>
        </div>
      </header>
      <div className={styles.drawerBody} ref={content}>
        {view === "quotes" ? (
          values.scenarioComparison ? (
            <SourceScenario comparison={values.scenarioComparison} />
          ) : sortedResults.length > 0 ? (
            <table className={styles.table + " " + styles.quotes}>
              <caption className="sr-only">Intenzioni di voto</caption>
              <thead>
                <tr>
                  <th scope="col">Lista</th>
                  <th scope="col" aria-sort="descending">
                    Quota
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedResults.map(({ label, share }) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    <td>{percent.format(share / 100)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className={styles.meta}>
              Quote da trascrivere dai grafici della fonte.
            </p>
          )
        ) : (
          <div className={styles.documents}>
            <h3>Scheda del sondaggio</h3>
            <dl className={styles.facts}>
              {methodology.sampleSize && (
                <div>
                  <dt>Campione</dt>
                  <dd>{number.format(methodology.sampleSize)} interviste</dd>
                </div>
              )}
              {methodology.mode && (
                <div>
                  <dt>Metodo</dt>
                  <dd>{methodology.mode}</dd>
                </div>
              )}
              {methodology.fieldworkStart && methodology.fieldworkEnd && (
                <div>
                  <dt>Interviste</dt>
                  <dd>
                    <DateValue value={methodology.fieldworkStart} /> –{" "}
                    <DateValue value={methodology.fieldworkEnd} />
                  </dd>
                </div>
              )}
              {methodology.nonExpressedShare != null && (
                <div>
                  <dt>Senza scelta espressa</dt>
                  <dd>{percent.format(methodology.nonExpressedShare / 100)}</dd>
                </div>
              )}
              {values.coalitionSubtotals && (
                <div>
                  <dt>Totali di coalizione</dt>
                  <dd>
                    {values.coalitionSubtotals
                      .map(
                        ({ label, share }) =>
                          label + " " + percent.format(share / 100),
                      )
                      .join(" · ")}
                  </dd>
                </div>
              )}
              {sortedResults.length > 0 && (
                <div>
                  <dt>Quote</dt>
                  <dd>
                    {wave.archivedPoll
                      ? `Dal deposito n. ${wave.archivedPoll.documentId}`
                      : wave.approvedPoll
                        ? "Validazione di Fonti"
                        : values.evidenceDeposit
                          ? `Trascritte dal deposito n. ${values.evidenceDeposit}`
                          : values.transcription === "verified"
                            ? "Verificate"
                            : values.transcription === "partial"
                              ? "Trascrizione parziale"
                              : "Da verificare"}
                  </dd>
                </div>
              )}
            </dl>
            {values.verificationNote && state !== "incomplete" && (
              <p className={styles.meta}>{values.verificationNote}</p>
            )}
            <h3>Deposito della Presidenza</h3>
            {wave.deposits.length === 0 ? (
              <>
                <p className={styles.meta} role="status">
                  {lookingUp
                    ? "Ricerca nell’archivio in corso…"
                    : lookupNotice ||
                      (historicalCheck &&
                        (historicalCheck.complete
                          ? "La ricerca per questa rilevazione non ha trovato corrispondenze."
                          : "La ricerca per questa rilevazione è stata parziale."))}
                  {historicalCheck && !lookingUp && (
                    <>
                      {" "}
                      <DateValue value={historicalCheck.checkedAt} withTime />
                    </>
                  )}
                </p>
                <form className={styles.actions} action={lookup}>
                  <button className="admin-secondary" disabled={lookingUp}>
                    Cerca il deposito nello storico
                  </button>
                </form>
              </>
            ) : (
              <ul>
                {wave.deposits.map(({ id, published }) => (
                  <li key={id}>
                    {published ? (
                      `Deposito n. ${id}`
                    ) : (
                      <>
                        <a href={pollDepositHref(id)}>Deposito n. {id}</a>
                        {wave.deposits.length === 1 && (
                          <>
                            {" "}
                            ·{" "}
                            <OutboundLink
                              href={`${pollDepositPdfHref(id)}?view=1`}
                            >
                              Apri PDF
                            </OutboundLink>
                          </>
                        )}
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <h3 className={styles.documentHeading}>Pubblicazioni originali</h3>
            <ul>
              {wave.publications.map(
                ({
                  source,
                  url,
                  evidence,
                  publishedAt,
                  publishedOn,
                  firstSeenAt,
                  references,
                }) => (
                  <li key={source}>
                    <OutboundLink href={url}>
                      {channels.get(source)?.name ?? source}
                    </OutboundLink>
                    <span className={styles.publicationTime}>
                      {publishedAt || publishedOn
                        ? "Pubblicato il "
                        : "Rilevato il "}
                      <DateValue
                        value={publishedAt ?? publishedOn ?? firstSeenAt}
                        withTime={Boolean(publishedAt || !publishedOn)}
                      />
                    </span>
                    {evidence.length > 0 && (
                      <div className={styles.graphs}>
                        {evidence.map((image, index) => (
                          <OutboundLink key={image} href={image}>
                            {new URL(image).pathname
                              .toLowerCase()
                              .endsWith(".pdf")
                              ? "Rapporto PDF"
                              : `Grafico ${index + 1}`}
                          </OutboundLink>
                        ))}
                      </div>
                    )}
                    {references?.map(({ label, url }) => (
                      <div key={url}>
                        <OutboundLink href={url}>{label}</OutboundLink>
                      </div>
                    ))}
                  </li>
                ),
              )}
            </ul>
          </div>
        )}
      </div>
      <footer className={styles.drawerFooter}>
        {state === "ready" ? (
          <form action={validate}>
            <button className="admin-primary" disabled={validating}>
              {validating ? "Validazione…" : "Conferma validazione"}
            </button>
          </form>
        ) : (
          <p role="status">
            {state === "approved"
              ? "Validata per le medie"
              : state === "archived"
                ? "Il deposito è già nell’archivio di ElectionOpen."
                : state === "scenario"
                  ? "La fonte riporta scenari con leader diversi. Manca una rilevazione di riferimento per le medie."
                  : missingData(wave)}
          </p>
        )}
        {state === "approved" && (
          <details className={styles.revocation}>
            <summary>Revoca validazione</summary>
            <form action={revoke}>
              <p>Rimuove la pubblicazione diretta da grafici e medie.</p>
              <label htmlFor="source-revocation-reason">
                Motivo della revoca
              </label>
              <textarea
                id="source-revocation-reason"
                name="reason"
                required
                maxLength={500}
                rows={2}
              />
              <button className="admin-secondary" disabled={revoking}>
                {revoking ? "Revoca in corso…" : "Conferma revoca"}
              </button>
            </form>
          </details>
        )}
        {notice && <p role="status">{notice}</p>}
        {revocationNotice && <p role="status">{revocationNotice}</p>}
      </footer>
    </>
  );
}

function SourceScenario({
  comparison,
}: {
  comparison: NonNullable<ReturnType<typeof ballot>["scenarioComparison"]>;
}) {
  const [sortColumn, setSortColumn] = useState<0 | 1>(0);
  const rows = comparison.results.toSorted(
    (a, b) => b.shares[sortColumn] - a.shares[sortColumn],
  );
  return (
    <table
      className={`${styles.table} ${styles.quotes} ${styles.scenarioTable}`}
    >
      <caption className="sr-only">Confronto degli scenari di voto</caption>
      <thead>
        <tr>
          <th scope="col">Lista</th>
          {comparison.headers.map((label, index) => (
            <th
              key={label}
              scope="col"
              aria-sort={index === sortColumn ? "descending" : "none"}
            >
              <button
                type="button"
                onClick={() => setSortColumn(index === 0 ? 0 : 1)}
              >
                {label}
              </button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ label, shares }) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{percent.format(shares[0] / 100)}</td>
            <td>{percent.format(shares[1] / 100)}</td>
          </tr>
        ))}
      </tbody>
      {comparison.turnout && (
        <tfoot>
          <tr>
            <th scope="row">Affluenza stimata</th>
            <td>{percent.format(comparison.turnout[0] / 100)}</td>
            <td>{percent.format(comparison.turnout[1] / 100)}</td>
          </tr>
        </tfoot>
      )}
    </table>
  );
}
