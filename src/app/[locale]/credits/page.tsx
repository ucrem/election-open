import { ArrowDownToLine, ArrowUpRight, ScrollText } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { OutboundLink } from "@/components/outbound-link";
import { SiteHeader } from "@/components/site-header";
import { Card } from "@/components/ui/card";
import { electoralLists } from "@/lib/electoral-lists";
import { geographySource } from "@/lib/geography";
import { isLocale, messages } from "@/lib/messages";
import { partyProfiles, partySymbol } from "@/lib/party-profiles";
import { partyRegister } from "@/lib/party-register";
import { pageMetadata } from "@/lib/seo";

const ccBySa = "https://creativecommons.org/licenses/by-sa/4.0/";

const namedSources: Partial<
  Record<string, { url: string; attribution?: string; license?: string }>
> = {
  "it-ir-03": { url: "https://www.alternativapopolare.it/" },
  "it-ir-04": {
    url: "https://www.fratelli-italia.it/fratelli-ditalia-cambia-simbolo/",
  },
  "it-ir-05": { url: "https://www.partitosocialista.it/" },
  "it-ir-19": { url: "https://www.svp.eu/" },
  "it-ir-20": {
    url: "https://commons.wikimedia.org/wiki/File:Forza_Italia_Berlusconi_PPE.png",
    attribution: "Forza Italia · Wikimedia Commons",
    license: ccBySa,
  },
  "it-ir-25": { url: "https://www.udc-italia.it/" },
  "it-ir-29": {
    url: "https://commons.wikimedia.org/wiki/File:PartitoDemocratico_logo.png",
    attribution: "Nicola Storto / Partito Democratico · Wikimedia Commons",
    license: ccBySa,
  },
  "it-ir-32": { url: "https://www.possibile.com/" },
  "it-ir-41": { url: "https://legaonline.it/la-settimana-leghista-39/" },
  "it-ir-47": { url: "https://www.piueuropa.eu/" },
  "it-ir-51": { url: "https://www.azione.it/" },
  "it-ir-52": { url: "https://www.italiaviva.it/logoufficiale" },
  "it-ir-53": { url: "https://radicali.it/" },
  "it-ir-56": { url: "https://www.noimoderati.it/" },
  "it-ir-63": { url: "https://www.movimento5stelle.eu/" },
  "it-ir-71": { url: "https://www.voltitalia.it/" },
  "it-ir-78": { url: "https://futuronazionale.it/il-logo/" },
};

const copy = {
  it: {
    introduction:
      "Fonti e attribuzioni per i simboli dei partiti, gli orientamenti politici e la cartografia di ElectionOpen.",
    symbols: "Simboli dei partiti",
    symbolNote:
      "I simboli identificano i partiti. Mantengono i rispettivi diritti e sono esclusi dalla licenza MIT dell’applicazione. Le copie pubblicate sono ridimensionate in proporzione e convertite in WebP.",
    register: "Simboli da statuti e documenti elettorali",
    registerNote:
      "Le fonti includono statuti depositati, siti ufficiali e documenti elettorali pubblici. Alcuni statuti riproducono il simbolo in scala di grigi.",
    orientation: "Orientamento politico",
    orientationNote:
      "Per i partiti coperti dal CHES Europe 2024 usiamo la scala generale da 0 (sinistra) a 10 (destra). Le schede dei partiti riportano le fonti delle altre classificazioni.",
    chesPaper: "Studio e metodologia CHES",
    fnStatute: "Statuto di Futuro Nazionale",
    map: "Confini cartografici",
    mapNote:
      "I confini amministrativi italiani di Istat sono semplificati e adattati per la mappa interattiva.",
    mapSource: "Confini amministrativi Istat",
    original: "Scarica i crediti in formato TXT",
    source: "Fonte",
  },
  en: {
    introduction:
      "Sources and attribution for party symbols, political alignment and ElectionOpen’s maps.",
    symbols: "Party symbols",
    symbolNote:
      "The symbols identify the parties. They retain their respective rights and are outside the application’s MIT license. The published copies are proportionally resized and converted to WebP.",
    register: "Symbols from statutes and electoral documents",
    registerNote:
      "Sources include registered statutes, official party websites and public electoral documents. Some statutes reproduce symbols in grayscale.",
    orientation: "Political alignment",
    orientationNote:
      "For parties covered by CHES Europe 2024, we use the general scale from 0 (left) to 10 (right). The party directory links to sources for the other classifications.",
    chesPaper: "CHES study and methodology",
    fnStatute: "Futuro Nazionale’s statute",
    map: "Map boundaries",
    mapNote:
      "Istat’s Italian administrative boundaries are simplified and adapted for the interactive map.",
    mapSource: "Istat administrative boundaries",
    original: "Download credits as TXT",
    source: "Source",
  },
};

const partyCredits = partyRegister.parties.flatMap((party) => {
  const { logo, logoSource } = partySymbol(party.id, party.statuteUrl);
  const named = namedSources[party.id];
  const url = named?.url ?? logoSource;
  return logo && url
    ? [
        {
          id: party.id,
          name: partyProfiles[party.id]?.name ?? party.name,
          logo,
          url,
          named,
        },
      ]
    : [];
});

const credits: typeof partyCredits = [
  ...partyCredits,
  ...Object.entries(electoralLists).flatMap(([id, list]) =>
    list?.logo && list.logoSource
      ? [
          {
            id,
            name: list.name,
            logo: list.logo,
            url: list.logoSource,
            named: { url: list.logoSource },
          },
        ]
      : [],
  ),
];

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return pageMetadata(locale, "credits");
}

function SymbolCredits({
  entries,
  sourceLabel,
}: {
  entries: typeof credits;
  sourceLabel: string;
}) {
  return (
    <ul className="grid list-none gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {entries.map(({ id, name, logo, url, named }) => (
        <li
          key={id}
          id={id}
          className="flex min-w-0 items-start gap-3 rounded-lg border border-outline bg-paper/50 p-3"
        >
          <Image
            src={logo}
            alt=""
            width={36}
            height={36}
            className="size-9 shrink-0 rounded object-contain"
          />
          <div className="min-w-0 text-sm wrap-break-word">
            <p className="font-semibold">{name}</p>
            {named?.attribution && (
              <p className="mt-0.5 text-xs text-muted">{named.attribution}</p>
            )}
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
              <OutboundLink className="law-link" href={url}>
                {sourceLabel}
              </OutboundLink>
              {named?.license && (
                <OutboundLink className="law-link" href={named.license}>
                  CC BY-SA 4.0
                </OutboundLink>
              )}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function CreditsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const text = copy[locale];

  return (
    <>
      <SiteHeader locale={locale} page="credits/" />
      <main id="content" className="page-shell methodology-page">
        <header className="methodology-hero">
          <div>
            <ScrollText
              size={23}
              className="methodology-hero-icon"
              aria-hidden="true"
            />
            <h1>{messages[locale].credits}</h1>
            <p>{text.introduction}</p>
          </div>
          <a className="quiet-button" href="/party-logos/credits.txt" download>
            <ArrowDownToLine size={16} aria-hidden="true" /> {text.original}
          </a>
        </header>
        <Card
          id="symbols"
          className="methodology-section"
          aria-labelledby="symbol-credits-title"
        >
          <h2 id="symbol-credits-title">{text.symbols}</h2>
          <p>{text.symbolNote}</p>
          <SymbolCredits
            entries={credits.filter((entry) => entry.named)}
            sourceLabel={text.source}
          />
          <details className="rounded-lg border border-outline p-3">
            <summary className="font-semibold">{text.register}</summary>
            <p className="section-note">{text.registerNote}</p>
            <SymbolCredits
              entries={credits.filter((entry) => !entry.named)}
              sourceLabel={text.source}
            />
          </details>
        </Card>
        <div className="grid gap-4 md:grid-cols-2">
          <Card
            id="orientation"
            className="methodology-section"
            aria-labelledby="orientation-credits-title"
          >
            <h2 id="orientation-credits-title">{text.orientation}</h2>
            <p>{text.orientationNote}</p>
            <ul className="grid gap-2 text-sm">
              <li>
                <OutboundLink
                  className="law-link"
                  href="https://www.chesdata.eu/ches-europe/"
                >
                  CHES Europe 2024
                </OutboundLink>
              </li>
              <li>
                <OutboundLink
                  className="law-link"
                  href="https://doi.org/10.1016/j.electstud.2025.102981"
                >
                  {text.chesPaper}
                </OutboundLink>
              </li>
              <li>
                <OutboundLink
                  className="law-link"
                  href="https://www.gazzettaufficiale.it/atto/serie_generale/caricaDettaglioAtto/originario?atto.codiceRedazionale=26A05996&atto.dataPubblicazioneGazzetta=2026-11-27"
                >
                  {text.fnStatute}
                </OutboundLink>
              </li>
              <li>
                <OutboundLink
                  className="law-link"
                  href="https://apnews.com/article/408cdca5d7dbdc5e0f95d00aa152019b"
                >
                  Associated Press
                </OutboundLink>
              </li>
            </ul>
          </Card>
          <Card
            id="map-boundaries"
            className="methodology-section"
            aria-labelledby="map-credits-title"
          >
            <h2 id="map-credits-title">{text.map}</h2>
            <p>{text.mapNote}</p>
            <ul className="grid gap-2 text-sm">
              <li>
                <OutboundLink className="law-link" href={geographySource}>
                  {text.mapSource}{" "}
                  <ArrowUpRight
                    size={14}
                    className="inline"
                    aria-hidden="true"
                  />
                </OutboundLink>
              </li>
              <li>
                <OutboundLink
                  className="law-link"
                  href="https://creativecommons.org/licenses/by/4.0/"
                >
                  CC BY 4.0
                </OutboundLink>
              </li>
            </ul>
          </Card>
        </div>
      </main>
    </>
  );
}
