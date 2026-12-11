import type { Metadata } from "next";
import { notFound } from "next/navigation";
import catalog from "../../../../data/it/poll-source-catalog.json";
import sourceMetadata from "../../../../public/data/v1/it/poll-source-metadata.json";
import { SiteHeader } from "@/components/site-header";
import { OutboundLink } from "@/components/outbound-link";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/date-format";
import { isLocale, messages } from "@/lib/messages";
import {
  municipalProjection,
  projectionLabel,
} from "@/lib/municipal-projection";
import { latestPollsAt } from "@/lib/party-polling";
import { readProgramCatalog } from "@/lib/program-catalog-server";
import { publicProgramReview } from "@/lib/program-document-review";
import {
  programDocumentStatuses,
  programDocumentStatusCopy,
} from "@/lib/program-document-status";
import { checkPublicationDocuments } from "@/lib/publication-quality";
import { pageMetadata } from "@/lib/seo";
import { sitePolling } from "@/lib/site-polling";
import { activePublication } from "@/lib/site-publication";

type Props = { params: Promise<{ locale: string }> };
const base = "/data/v1/it/";
const officialArchive =
  "https://www.sondaggipoliticoelettorali.it/ListaSondaggi.aspx?st=SONDAGGI";
const acquisition = {
  source:
    "https://github.com/ucrem/election-open/actions/runs/48545898578#artifacts",
  checkedAt: "2026-12-10T12:28:15Z",
  publisherErrors: 2,
  archiveErrors: 4,
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return pageMetadata(locale, "data-quality");
}

export default async function DataQualityPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const it = locale === "it";
  const text = messages[locale];
  const unavailableProfiles = municipalProjection.unattributedGroups
    .map((group) => projectionLabel(group, text))
    .join(", ");
  const [active, polling, programs] = await Promise.all([
    activePublication(),
    sitePolling(),
    readProgramCatalog(),
  ]);
  const documentReviewTotals = Object.fromEntries(
    programDocumentStatuses.map((status) => [status, 0]),
  );
  for (const record of programs.records)
    documentReviewTotals[publicProgramReview(record).status] += 1;
  const programDocumentCopy = programDocumentStatusCopy[locale];
  const { history, analytics } = polling;
  const manifest = active?.manifest;
  const cohort = latestPollsAt(analytics.currentPolls, analytics.latest);
  const review = history.polls.filter(
    ({ averagePolicy }) => averagePolicy === "requires-review",
  );
  const excluded = history.polls.filter(
    ({ averagePolicy }) => averagePolicy === "excluded",
  );
  const metadataById = new Map(
    sourceMetadata.polls.map((row) => [row.documentId, row]),
  );
  const metadataBySource = new Map(
    sourceMetadata.polls
      .filter(({ documentId }) => documentId === null)
      .map((row) => [row.sourceUrl, row]),
  );
  const metadataByDeposit = new Map(
    sourceMetadata.polls
      .filter(
        ({ documentId, depositId }) =>
          documentId === null && depositId !== null,
      )
      .map((row) => [row.depositId, row]),
  );
  const sourceRecord = ({
    documentId,
    publicationUrl,
    fieldworkEnd,
    sampleSize,
    questionType,
  }: (typeof history.polls)[number]) => {
    const linked =
      metadataById.get(documentId) ??
      (publicationUrl ? metadataBySource.get(publicationUrl) : undefined);
    const deposit = metadataByDeposit.get(documentId);
    return (
      linked ??
      (deposit?.validThrough === fieldworkEnd &&
      deposit.question.declaredSampleSize === sampleSize &&
      deposit.question.type === questionType
        ? deposit
        : undefined)
    );
  };
  const sourceRows = history.polls
    .map(sourceRecord)
    .filter((row) => row !== undefined);
  const completeQuestions = sourceRows.filter(
    ({ question }) => question.textKind === "full-wording",
  ).length;
  const questionHeadings = sourceRows.filter(
    ({ question }) => question.textKind === "deposit-heading",
  ).length;
  const knownQuestionSamples = sourceRows.filter(
    ({ question }) => question.effectiveSampleSize !== null,
  ).length;
  const official = history.polls.filter(
    (poll) =>
      poll.documentId > 0 ||
      poll.sourcePublication?.depositId !== undefined ||
      sourceRecord(poll)?.depositId != null,
  ).length;
  const monitors = [
    ...new Set(catalog.series.map(({ institute }) => institute)),
  ];
  const unknown = it ? "Sconosciuto" : "Unknown";
  const day = (value: string) =>
    formatDate(text.snapshotDateFormat, value, { dateStyle: "long" });
  const dateTime = new Intl.DateTimeFormat(text.snapshotDateFormat, {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Rome",
  });
  const stats = [
    [
      it ? "Ultima diffusione inclusa" : "Latest included release",
      day(analytics.latest),
    ],
    [
      it
        ? "Acquisizione riportata nello storico"
        : "Retrieval date on the archive",
      day(history.retrievedOn),
    ],
    [
      it ? "Validazione della fotografia" : "Snapshot validation",
      manifest ? dateTime.format(new Date(manifest.generatedAt)) : unknown,
    ],
    [
      it
        ? "Rilevazioni nazionali nello storico"
        : "National polls in the archive",
      history.polls.length,
    ],
    [
      it
        ? "Istituti monitorati da catalogo"
        : "Pollsters in the monitored catalog",
      monitors.length,
    ],
    [
      it
        ? "Istituti ammessi alla media corrente"
        : "Pollsters in the current average",
      cohort.length,
    ],
    [
      it
        ? "Rilevazioni dello storico in revisione"
        : "Archive records under review",
      review.length,
    ],
    [
      it
        ? "Rilevazioni escluse dallo storico di calcolo"
        : "Archive records excluded from calculation",
      excluded.length,
    ],
    [
      it
        ? "Rilevazioni con ID di deposito PCM"
        : "Polls with a PCM deposit reference",
      `${official}/${history.polls.length}`,
    ],
    [
      it
        ? "Rilevazioni con metadati editoriali V1"
        : "Polls with V1 editorial metadata",
      `${sourceRows.length}/${history.polls.length}`,
    ],
    [
      it ? "Quesiti con testo integrale" : "Questions with full wording",
      `${completeQuestions}/${history.polls.length}`,
    ],
    [
      it ? "Quesiti con sola intestazione" : "Questions with heading only",
      `${questionHeadings}/${history.polls.length}`,
    ],
    [
      it ? "Quesiti non documentati" : "Undocumented questions",
      `${history.polls.length - completeQuestions - questionHeadings}/${history.polls.length}`,
    ],
    [
      it
        ? "Quesiti con campione effettivo dichiarato"
        : "Polls with a reported question sample",
      `${knownQuestionSamples}/${history.polls.length}`,
    ],
  ];
  const labels = {
    pollingSchema: it
      ? "Schemi dei sondaggi, intervalli di campo e totali di scheda"
      : "Polling schemas, fieldwork intervals and ballot totals",
    programCatalog: it
      ? "Schema e identificativi del catalogo programmi"
      : "Program catalog schema and identifiers",
    currentMembership: it
      ? "Identità tra le schede correnti e lo storico"
      : "Current ballots match the archive",
    eligibleCurrent: it
      ? "Ammissibilità delle rilevazioni correnti"
      : "Eligibility of current polls",
    distinctDeposits: it
      ? "Unicità dei depositi PCM noti"
      : "Uniqueness of known PCM deposits",
    rectifiedFieldwork: it
      ? "Date di fine campo conformi al registro delle rettifiche"
      : "Fieldwork end dates match the corrections ledger",
  };
  const automatic = active
    ? Object.entries(checkPublicationDocuments(active)).map(
        ([key, passed]) => ({
          label: labels[key as keyof typeof labels],
          passed,
        }),
      )
    : [];
  if (active)
    automatic.push({
      label: it
        ? "Impronte del manifest e dei dataset dinamici"
        : "Manifest and dynamic dataset digests",
      passed: true,
    });

  return (
    <>
      <SiteHeader locale={locale} page="data-quality" />
      <main
        id="content"
        className="page-shell"
        data-publication-id={manifest?.publicationId}
      >
        <div className="workspace space-y-5">
          <h1 className="text-3xl font-semibold">
            {it
              ? "Qualità e trasparenza dei dati"
              : "Data quality and transparency"}
          </h1>
          <Card className="methodology-section">
            <h2>{it ? "Fotografia pubblicata" : "Published snapshot"}</h2>
            <p className="break-all">
              {manifest ? (
                <a
                  className="law-link"
                  href={`/publication/it/${manifest.publicationId}/`}
                >
                  {manifest.publicationId}
                </a>
              ) : it ? (
                "Fotografia attiva convalidata non disponibile in questo ambiente."
              ) : (
                "A validated active snapshot is unavailable in this environment."
              )}
            </p>
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {stats.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd className="font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <p>
              {it ? "Istituti monitorati" : "Monitored pollsters"} ·{" "}
              {monitors.join(", ")}
            </p>
            <p>
              {it ? "Istituti nella media" : "Pollsters in the average"} ·{" "}
              {cohort.map(({ pollster }) => pollster).join(", ")}
            </p>
          </Card>
          <Card className="methodology-section">
            <h2>
              {it
                ? "Verifica documentale dei programmi"
                : "Programme documentary review"}
            </h2>
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {programDocumentStatuses.map((status) => (
                <div key={status} data-document-review-count={status}>
                  <dt>{programDocumentCopy[status]}</dt>
                  <dd className="font-semibold">
                    {documentReviewTotals[status]}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card className="methodology-section">
            <h2>{it ? "Controlli automatici" : "Automated checks"}</h2>
            {active ? (
              <ul>
                {automatic.map(({ label, passed }) => (
                  <li key={label}>
                    {label} ·{" "}
                    <strong>
                      {passed
                        ? it
                          ? "Superato"
                          : "Passed"
                        : it
                          ? "Fallito"
                          : "Failed"}
                    </strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                {it
                  ? "Controlli sulla versione attiva non eseguiti."
                  : "Active snapshot checks were not run."}
              </p>
            )}
            <p>
              {it
                ? "I controlli eseguiti qui riguardano il contenuto della fotografia. La riconciliazione delle fonti, la revisione editoriale e le prove del deployment richiedono riscontri distinti."
                : "These checks validate the snapshot contents. Source reconciliation, editorial review and deployment tests require their own evidence."}
            </p>
          </Card>
          <Card className="methodology-section">
            <h2>
              {it
                ? "Acquisizione e decisioni documentate"
                : "Acquisition and documented decisions"}
            </h2>
            <p>
              {it
                ? "Ultima acquisizione documentata nell’audit"
                : "Last acquisition documented in the audit"}{" "}
              <time dateTime={acquisition.checkedAt}>
                {dateTime.format(new Date(acquisition.checkedAt))}
              </time>
              {" · "}
              {it
                ? `${acquisition.publisherErrors} errori temporanei sulle fonti di diffusione e ${acquisition.archiveErrors} sui depositi ufficiali.`
                : `${acquisition.publisherErrors} temporary errors on publisher sources and ${acquisition.archiveErrors} on official deposits.`}{" "}
              <OutboundLink className="law-link" href={acquisition.source}>
                {it ? "Risultati dell’esecuzione" : "Run results"}
              </OutboundLink>
            </p>
            <ul>
              {[...excluded, ...review].map((poll) => {
                const { documentId, pollster, averagePolicy, publicationUrl } =
                  poll;
                const metadata = sourceRecord(poll);
                const historicalSample =
                  metadata?.question.sampleKind ===
                  "sample-with-historical-interviews";
                return (
                  <li key={documentId}>
                    <OutboundLink
                      className="law-link"
                      href={
                        metadata?.sourceUrl ?? publicationUrl ?? officialArchive
                      }
                    >
                      {pollster}
                      {documentId > 0 ? ` · PCM ${documentId}` : ""}
                    </OutboundLink>
                    {" · "}
                    {averagePolicy === "excluded"
                      ? it
                        ? "Esclusa"
                        : "Excluded"
                      : it
                        ? "In revisione"
                        : "Under review"}
                    {" · "}
                    {historicalSample
                      ? it
                        ? "Il campione dichiarato include interviste storiche."
                        : "The declared sample includes historical interviews."
                      : it
                        ? "Motivazione puntuale da documentare."
                        : "A case-specific reason awaits documentation."}
                  </li>
                );
              })}
              {sourceMetadata.reviews.map((entry) => (
                <li key={entry.sourceUrl}>
                  <OutboundLink className="law-link" href={entry.sourceUrl}>
                    Only Numbers · Realpolitik
                  </OutboundLink>
                  {" · "}
                  {it ? "In revisione" : "Under review"}
                  {" · "}
                  {it ? entry.reason : entry.reasonEn}
                </li>
              ))}
            </ul>
          </Card>
          <Card className="methodology-section">
            <h2>
              {it
                ? "Metodi, limiti e rettifiche"
                : "Methods, limits and corrections"}
            </h2>
            <ul>
              <li>
                <a
                  className="law-link"
                  href={`/${locale}/methodology/#polling-average`}
                >
                  {it
                    ? "Media di lista V1, finestra di 21 giorni e pesi di campione"
                    : "List-vote average V1, 21-day window and sample weights"}
                </a>
              </li>
              <li>
                <a
                  className="law-link"
                  href={`/${locale}/methodology/#coalition-average`}
                >
                  {it
                    ? "Quote di coalizione per scheda, metodo V1"
                    : "Ballot-level coalition shares, method V1"}
                </a>
              </li>
              <li>
                <a
                  className="law-link"
                  href={`/${locale}/methodology/#map-projection`}
                >
                  {it
                    ? "Proiezione territoriale e limiti di accuratezza"
                    : "Territorial projection and accuracy limits"}
                </a>
                {" · "}
                {municipalProjection.modelVersion}
                {" · "}
                {new Intl.NumberFormat(text.snapshotDateFormat).format(
                  municipalProjection.projectedMunicipalityCount,
                )}
                /
                {new Intl.NumberFormat(text.snapshotDateFormat).format(
                  municipalProjection.municipalityCount,
                )}{" "}
                {it
                  ? "comuni con base storica comparabile"
                  : "municipalities with a comparable baseline"}
                <p>
                  {text.mapProfileUnavailable}
                  {" · "}
                  {unavailableProfiles}
                </p>
              </li>
              <li>
                <a
                  className="law-link"
                  href={`/${locale}/methodology/#seat-simulator`}
                >
                  {it
                    ? "Simulazione proporzionale a maggiori resti V1"
                    : "Largest-remainder proportional simulator V1"}
                </a>
              </li>
              <li>
                <a
                  className="law-link"
                  href={base + "poll-rectifications.json"}
                >
                  {it ? "Registro delle rettifiche" : "Corrections ledger"}
                </a>
              </li>
              <li>
                <a
                  className="law-link"
                  href={base + "poll-source-metadata.json"}
                >
                  {it
                    ? "Metadati delle fonti e perimetro di verifica"
                    : "Source metadata and verification coverage"}
                </a>
              </li>
              <li>
                <a
                  className="law-link"
                  href={base + "national-polls-history.json"}
                >
                  {it
                    ? "Storico nazionale scaricabile"
                    : "Download the national archive"}
                </a>
              </li>
              <li>
                <a className="law-link" href={base + "publication.json"}>
                  {it
                    ? "Manifest e download della versione"
                    : "Publication manifest and downloads"}
                </a>
              </li>
            </ul>
          </Card>
        </div>
      </main>
    </>
  );
}
