import type { Metadata } from "next";
import { ArrowUpRight, History } from "lucide-react";
import { notFound } from "next/navigation";
import { OutboundLink } from "@/components/outbound-link";
import { SiteHeader } from "@/components/site-header";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/date-format";
import { isLocale, messages } from "@/lib/messages";
import { pageMetadata } from "@/lib/seo";

const releases = [
  { version: "v0.4.0", date: "2026-12-09" },
  { version: "v0.3.1", date: "2026-12-08" },
  { version: "v0.3.0", date: "2026-12-08" },
  { version: "v0.2.1", date: "2026-12-07" },
  { version: "v0.2.0", date: "2026-12-07" },
  { version: "v0.1.0", date: "2026-12-06" },
] as const;

const content = {
  it: {
    pollingSourcesHeading: "Sondaggi, rettifiche e dati versionati",
    pollingSourcesChanges: [
      "Le rilevazioni validate da istituti ed editori entrano nelle medie e nei grafici alla pubblicazione su ElectionOpen. Il deposito della Presidenza viene collegato quando è disponibile.",
      "Nell’area riservata, Fonti riunisce Rilevazioni e Depositi. La tabella mostra lo stato della validazione e apre le percentuali e i PDF nei dettagli.",
      "Recupero dei depositi con campioni descritti come aventi diritto al voto e possibilità di revocare una validazione con motivazione.",
      "Metodologia aggiornata e date distinte per le medie nazionali e la proiezione usata da mappa e simulatore.",
      "Rettificate le date di fine campo di 45 rilevazioni e ricalcolato il grafico storico. Il registro pubblico documenta le date precedenti e quelle corrette.",
      "Il manifest pubblico identifica lo snapshot attivo e riporta i checksum dei dataset. I download di sondaggi e programmi restano consultabili per versione.",
      "Le schede di M5S, +Europa e Alternativa Popolare distinguono orientamento, rapporti di coalizione, gruppo parlamentare e appartenenza alla maggioranza.",
      "Il dataset parlamentare comprende 638 eventi di voto, incluse le letture aggiunte per le leggi 180/2026 e 80/2025.",
      "La Home mette in apertura la media dei voti di lista per coalizione. Il quesito diretto del singolo sondaggio compare nella scheda della legge elettorale.",
      "Il Movimento 5 Stelle è indicato come progressista indipendente e rientra nell’area sinistra e centrosinistra nel grafico per orientamento.",
    ],
    seoHeading: "Indicizzazione e fonti più accessibili",
    seoChanges: [
      "Reindirizzamenti permanenti verso gli indirizzi ufficiali e protezione delle anteprime dall’indicizzazione.",
      "Titoli bilingui più specifici e dati strutturati per le pagine e i dataset pubblici.",
      "Data dell’ultima verifica in Programmi e collegamento ai documenti depositati nel 2022.",
      "Aggiornato il controllo automatico delle fonti dei programmi del PD e di +Europa.",
    ],
    programsHeading: "Programmi elettorali e impegni del Governo",
    programsChanges: [
      "Catalogo con proposte di partiti e coalizioni, archivio 2022 e confronto per tema.",
      "Verifica dei 149 punti dell’accordo di governo del 2022, con atti e fonti sullo stato di attuazione.",
      "Votazioni su 381 leggi della XIX legislatura, con risultati per gruppo e voti nominali dove documentati.",
      "Schede dei partiti aggiornate con fonti, simboli e andamento nei sondaggi. Il registro distingue le organizzazioni con attività documentata e quelle in archivio.",
      "Revisione e pubblicazione delle schede dall’area riservata.",
    ],
    description: "Le versioni pubbliche e le novità di ElectionOpen.",
    adminHeading: "Area riservata e sondaggi da Supabase",
    adminChanges: [
      "Area riservata con 2FA per importare, verificare e pubblicare i sondaggi nazionali.",
      "Home, pagina Sondaggi, schede dei partiti e download aggiornati direttamente da Supabase alla pubblicazione dei dati.",
      "Estrazione dei dati dai PDF approvati tramite un job in background.",
    ],
    latestHeading: "Sondaggi verificati e nuove medie",
    latestChanges: [
      "Undici rilevazioni verificate aggiunte allo storico. Cinque sono idonee per le medie. Lo storico mostra lo stato di idoneità.",
      "Orientamento politico in Home con quote ordinate, periodo e istituti. Nuova media di indecisi e astenuti nella pagina Sondaggi.",
      "Proiezioni comunali aggiornate e verifica della versione dei dataset pubblicati.",
      "Controllo automatico dell’archivio ufficiale e Vercel Web Analytics sulle pagine pubbliche in produzione.",
    ],
    heading: "Prima versione pubblica",
    changes: [
      "Panoramica italiana con medie dei sondaggi, andamento dei partiti e fonti consultabili.",
      "Confronto a 12 mesi, archivio delle rilevazioni e download dei dati nazionali.",
      "Mappa con proiezioni comunali, sondaggi locali dove disponibili e risultati della Camera del 2022.",
      "Registro dei partiti, guida alla legge elettorale e simulatore proporzionale dei seggi.",
      "Interfaccia in italiano e inglese, temi chiaro e scuro e metodologia con esempi di calcolo.",
    ],
    releaseLink: "Release su GitHub",
  },
  en: {
    pollingSourcesHeading: "Polling, corrections and versioned data",
    pollingSourcesChanges: [
      "Approved surveys from pollsters and publishers enter the averages and charts when published on ElectionOpen. The government filing is linked when available.",
      "The admin Sources section brings surveys and filings together. The tables show review status and open vote shares and PDFs in the detail panel.",
      "Import support for filings whose samples are described as eligible voters, plus the option to revoke an approval and record a reason.",
      "Updated methodology and separate dates for national averages and the projection used by the map and seat simulator.",
      "Corrected the fieldwork end dates for 45 polls and recalculated the historical chart. The public corrections ledger records the previous and corrected dates.",
      "The public manifest identifies the active snapshot and lists dataset checksums. Polling and program downloads remain available by version.",
      "The M5S, +Europa and Alternativa Popolare profiles distinguish political orientation, coalition relationships, parliamentary groups and government majority membership.",
      "The parliamentary dataset covers 638 voting events, including newly recorded votes on laws 180/2026 and 80/2025.",
      "The home page leads with the coalition average based on party-list votes. The direct question from one poll is shown in the electoral law panel.",
      "The Five Star Movement is identified as independent progressive and counted in the left and centre-left category in the orientation chart.",
    ],
    seoHeading: "Search indexing and easier access to sources",
    seoChanges: [
      "Permanent redirects to the canonical addresses and indexing protection for previews.",
      "More specific bilingual titles and structured data for public pages and datasets.",
      "The Programs page shows the latest verification date and links to the official 2022 filings.",
      "Updated automated source checks for the PD and +Europa program catalog.",
    ],
    programsHeading: "Election programs and government commitments",
    programsChanges: [
      "Catalog of party and coalition proposals, 2022 archive and topic comparison.",
      "Review of all 149 items in the 2022 government agreement, with legislation and sources on implementation.",
      "Votes on 381 laws from Italy’s 19th Parliament, with group results and individual votes where documented.",
      "Updated party profiles with sources, symbols and polling trends. The directory shows which organisations have documented activity and which are archived.",
      "Review and publishing workflow in the admin area.",
    ],
    description: "Public releases and changes to ElectionOpen.",
    adminHeading: "Admin area and Supabase-backed polling",
    adminChanges: [
      "A two-factor admin area for importing, reviewing and publishing national polls.",
      "The home page, Polls, party profiles and downloads read updates directly from Supabase as soon as the data is published.",
      "A background job extracts polling data from approved PDFs.",
    ],
    latestHeading: "Verified surveys and new polling averages",
    latestChanges: [
      "Eleven verified surveys added to the archive. Five are eligible for the averages. The archive shows their eligibility status.",
      "Political orientation on the home page with ranked shares, time period and pollsters. The Polls page shows the average share of undecided respondents and abstainers.",
      "Updated municipal projections and verification of the published dataset version.",
      "Automatic checks of the official archive and Vercel Web Analytics on production public pages.",
    ],
    heading: "First public release",
    changes: [
      "Italian dashboard with national polling averages, party trends and source references.",
      "A 12-month comparison chart, a survey archive and downloadable national polling data.",
      "Map with municipal projections, local polls where available and 2022 Chamber results.",
      "Party directory, electoral law guide and proportional seat simulator.",
      "Italian and English interfaces, light and dark themes, and worked methodology examples.",
    ],
    releaseLink: "GitHub release",
  },
};

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return pageMetadata(locale, "changelog");
}

export default async function ChangelogPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const copy = content[locale];
  const entries = {
    "v0.4.0": {
      heading: copy.pollingSourcesHeading,
      changes: copy.pollingSourcesChanges,
    },
    "v0.3.1": { heading: copy.seoHeading, changes: copy.seoChanges },
    "v0.3.0": { heading: copy.programsHeading, changes: copy.programsChanges },
    "v0.2.1": { heading: copy.adminHeading, changes: copy.adminChanges },
    "v0.2.0": { heading: copy.latestHeading, changes: copy.latestChanges },
    "v0.1.0": { heading: copy.heading, changes: copy.changes },
  };

  return (
    <>
      <SiteHeader locale={locale} page="changelog" />
      <main id="content" className="page-shell methodology-page">
        <header className="methodology-hero">
          <div>
            <History
              size={23}
              className="methodology-hero-icon"
              aria-hidden="true"
            />
            <h1>Changelog</h1>
            <p>{copy.description}</p>
          </div>
        </header>
        {releases.map(({ version, date }) => (
          <Card
            key={version}
            id={version}
            className="mt-5 max-w-3xl"
            aria-labelledby={`release-title-${version}`}
          >
            <div className="card-heading">
              <div>
                <h2 id={`release-title-${version}`}>
                  {entries[version].heading}
                </h2>
                <p>
                  <strong className="text-accent">{version}</strong> ·{" "}
                  <time dateTime={date}>
                    {formatDate(messages[locale].snapshotDateFormat, date, {
                      dateStyle: "long",
                    })}
                  </time>
                </p>
              </div>
              <OutboundLink
                className="quiet-button"
                href={`https://github.com/ucrem/election-open/releases/tag/${version}`}
              >
                {copy.releaseLink}
                <ArrowUpRight size={16} aria-hidden="true" />
              </OutboundLink>
            </div>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">
              {entries[version].changes.map((change) => (
                <li key={change}>{change}</li>
              ))}
            </ul>
          </Card>
        ))}
      </main>
    </>
  );
}
