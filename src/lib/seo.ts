import type { Metadata } from "next";
import { allowIndexing, siteOrigin } from "@/lib/indexing";
import { locales, type Locale } from "@/lib/messages";

const pageCopy = {
  "": {
    it: {
      title: "Simulatore elettorale e proiezioni dei seggi in Italia",
      description:
        "Simula i seggi alla Camera e al Senato, esplora le proiezioni per territorio e consulta le intenzioni di voto e le fonti di ElectionOpen.",
    },
    en: {
      title: "Italian Election Simulator and Seat Projections",
      description:
        "Simulate seats in Italy’s Chamber and Senate, explore projections by area and consult voting intentions and their sources.",
    },
  },
  polls: {
    it: {
      title: "Sondaggi politici e intenzioni di voto in Italia",
      description:
        "Consulta la media dei sondaggi politici in Italia, confronta partiti e istituti e scarica lo storico delle rilevazioni con le fonti.",
    },
    en: {
      title: "Italian Political Polls and Voting Intentions",
      description:
        "See Italy’s polling averages, compare voting intentions by party and polling firm, and download the survey archive with sources.",
    },
  },
  parties: {
    it: {
      title: "Partiti politici italiani e registro ufficiale",
      description:
        "Esplora i partiti iscritti al registro italiano. Consulta statuti, orientamento, sedi, rappresentanti e medie dei sondaggi quando disponibili.",
    },
    en: {
      title: "Italian Political Parties and Official Register",
      description:
        "Browse Italy’s registered political parties, their statutes, political alignment, headquarters, leadership and available polling averages.",
    },
  },
  programs: {
    it: {
      title: "Programmi elettorali italiani e impegni del Governo",
      description:
        "Confronta le proposte dei partiti italiani, consulta i programmi elettorali del 2022 e segui le misure del Governo con atti e fonti originali.",
    },
    en: {
      title: "Italian Election Programs and Government Commitments",
      description:
        "Compare Italian party proposals, browse the 2022 election programs and follow government measures through official documents and data.",
    },
  },
  methodology: {
    it: {
      title: "Metodologia dei sondaggi e delle proiezioni",
      description:
        "Scopri come ElectionOpen calcola la media dei sondaggi, costruisce le proiezioni per territorio e simula i seggi. Fonti, dati ed esempi di calcolo.",
    },
    en: {
      title: "Polling and Election Projection Methodology",
      description:
        "See how ElectionOpen calculates polling averages, models local results and simulates seats, with source data, limitations and worked examples.",
    },
  },
  "data-quality": {
    it: {
      title: "Qualità e trasparenza dei dati",
      description:
        "Consulta la versione pubblicata, la copertura delle fonti, i controlli, le esclusioni e il registro delle rettifiche di ElectionOpen.",
    },
    en: {
      title: "Data quality and transparency",
      description:
        "See ElectionOpen’s active snapshot, source coverage, checks, exclusions and corrections.",
    },
  },
  "electoral-law": {
    it: {
      title: "Legge elettorale italiana 180/2026",
      description:
        "Come funzionano la soglia del 42%, il premio di governabilità e l’assegnazione dei seggi alla Camera e al Senato. Con il testo in Gazzetta Ufficiale.",
    },
    en: {
      title: "Italian Electoral Law 180/2026 Explained",
      description:
        "Understand Italy’s 42% threshold, governability bonus and seat allocation for the Chamber and Senate, with the original Official Gazette text.",
    },
  },
  changelog: {
    it: {
      title: "Changelog e versioni pubbliche",
      description:
        "Segui le nuove versioni di ElectionOpen e leggi le modifiche a sondaggi, mappe, simulazioni e interfaccia. Con i link alle release su GitHub.",
    },
    en: {
      title: "Changelog and Public Releases",
      description:
        "Follow ElectionOpen releases and changes to polls, maps, simulations and the interface, with links to the published GitHub releases.",
    },
  },
  credits: {
    it: {
      title: "Crediti, simboli dei partiti e fonti",
      description:
        "Consulta le attribuzioni dei simboli dei partiti italiani, le relative licenze e le fonti degli orientamenti politici e dei confini cartografici.",
    },
    en: {
      title: "Credits, Party Symbols and Sources",
      description:
        "Find attribution and licenses for Italian party symbols and the sources behind political alignment and ElectionOpen’s map boundaries.",
    },
  },
};

export type SitePage = keyof typeof pageCopy;
export const sitePages = Object.keys(pageCopy) as SitePage[];

export function pageUrl(locale: Locale, page: SitePage) {
  return new URL(`/${locale}/${page ? `${page}/` : ""}`, siteOrigin).href;
}

export function alternateUrls(page: SitePage) {
  const it = pageUrl("it", page);
  return { it, en: pageUrl("en", page), "x-default": it };
}

export function pageMetadata(locale: Locale, page: SitePage = ""): Metadata {
  const copy = pageCopy[page][locale];
  const title = `${copy.title} | ElectionOpen`;
  const canonical = pageUrl(locale, page);
  const image = new URL("/social-card.png", siteOrigin).href;
  const regional = { it: "it_IT", en: "en_GB" };

  return {
    metadataBase: siteOrigin,
    title,
    description: copy.description,
    alternates: { canonical, languages: alternateUrls(page) },
    icons: {
      icon: { url: "/favicon-italy.svg", type: "image/svg+xml", sizes: "any" },
    },
    robots: { index: allowIndexing, follow: allowIndexing },
    openGraph: {
      type: "website",
      siteName: "ElectionOpen",
      url: canonical,
      title,
      description: copy.description,
      locale: regional[locale],
      alternateLocale: locales
        .filter((value) => value !== locale)
        .map((value) => regional[value]),
      images: [{ url: image, width: 1200, height: 630, alt: "ElectionOpen" }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: copy.description,
      images: [{ url: image, alt: "ElectionOpen" }],
    },
  };
}

export function breadcrumbName(locale: Locale, page: Exclude<SitePage, "">) {
  return pageCopy[page][locale].title;
}
