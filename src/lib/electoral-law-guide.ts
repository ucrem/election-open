import type { Locale } from "./messages";
import { italianElectoralLaw } from "./italian-electoral-law";

type ArticleNumber = 1 | 2 | 6;

type Guide = {
  title: string;
  description: string;
  publication: string;
  effective: string;
  officialText: string;
  back: string;
  article: string;
  sections: {
    id: string;
    title: string;
    paragraphs: string[];
    articles: ArticleNumber[];
  }[];
};

export const electoralLawUrl = italianElectoralLaw.officialUrl;

export function electoralLawArticleUrl(article: ArticleNumber) {
  return `https://www.gazzettaufficiale.it/atto/serie_generale/caricaArticolo?art.codiceRedazionale=26G00201&art.dataPubblicazioneGazzetta=2026-10-09&art.flagTipoArticolo=0&art.idArticolo=${article}&art.idGruppo=0&art.idSottoArticolo=1&art.idSottoArticolo1=10&art.progressivo=0&art.versione=1`;
}

export const electoralLawGuide: Record<Locale, Guide> = {
  it: {
    title: "Come funziona la legge elettorale",
    description:
      "La legge n. 180 del 9 ottobre 2026 disciplina le elezioni della Camera e del Senato con un riparto prevalentemente proporzionale e un eventuale premio di governabilità.",
    publication: "Gazzetta Ufficiale, Serie Generale n. 235 del 9 ottobre 2026",
    effective: "In vigore dal 24 ottobre 2026",
    officialText: "Leggi il testo in Gazzetta Ufficiale",
    back: "Torna al quadro elettorale",
    article: "Articolo",
    sections: [
      {
        id: "bonus",
        title: "Quando scatta il premio di governabilità",
        paragraphs: [
          "La stessa lista o coalizione, collegata formalmente tra le due elezioni, deve arrivare prima a livello nazionale e ottenere almeno il 42% dei voti validi sia alla Camera sia al Senato. Le due verifiche usano i risultati effettivi di ciascuna Camera.",
          "Il premio prevede 70 seggi alla Camera e 35 al Senato. Il totale dei seggi della forza premiata è limitato a 220 deputati e 113 senatori, esclusi gli eletti nella circoscrizione Estero. Se i requisiti mancano o si rinnova una sola Camera, i seggi riservati al premio tornano al riparto proporzionale.",
        ],
        articles: [1, 2],
      },
      {
        id: "ballot",
        title: "Come si vota",
        paragraphs: [
          "Nei collegi plurinominali ordinari si vota per una lista. Si possono indicare fino a tre preferenze per candidati di quella lista, escluso il capolista, secondo le regole sulle preferenze di genere. Il voto espresso sul solo riquadro delle candidature al premio, se comune a più liste, si distribuisce tra le liste in proporzione ai voti ottenuti nel collegio.",
        ],
        articles: [1, 2],
      },
      {
        id: "allocation",
        title: "Come si ripartiscono i seggi",
        paragraphs: [
          "I seggi proporzionali si distribuiscono tra le liste e le coalizioni ammesse in base ai voti. Il riparto parte a livello nazionale per la Camera e si svolge su base regionale per il Senato.",
          "Per accedere al riparto, le soglie nazionali ordinarie sono il 3% per le liste e il 10% per le coalizioni, che devono anche includere almeno una lista qualificata. La legge prevede criteri ulteriori per alcune liste coalizzate e, nei casi previsti, per il radicamento regionale e le minoranze linguistiche.",
          "Valle d’Aosta e Trentino-Alto Adige/Südtirol seguono regole territoriali specifiche, che conservano collegi uninominali. La circoscrizione Estero ha un riparto proprio.",
        ],
        articles: [1, 2, 6],
      },
    ],
  },
  en: {
    title: "How Italy’s electoral law works",
    description:
      "Law No. 180 of 9 October 2026 governs elections to the Chamber of Deputies and Senate. It allocates seats mainly by proportional representation, with a possible governability bonus.",
    publication:
      "Italian Official Gazette, General Series No. 235, 9 October 2026",
    effective: "In force since 24 October 2026",
    officialText: "Read the law in the Official Gazette",
    back: "Back to the election dashboard",
    article: "Article",
    sections: [
      {
        id: "bonus",
        title: "When the governability bonus applies",
        paragraphs: [
          "The same list or coalition, formally linked across the two elections, must come first nationally and receive at least 42% of valid votes in both the Chamber and the Senate. Each check uses the actual result for that house.",
          "The law sets aside 70 bonus seats in the Chamber and 35 in the Senate. The recipient’s total is capped at 220 deputies and 113 senators, excluding members elected in the Overseas constituency. If the conditions are unmet or only one house is up for election, the reserved seats go back into the proportional allocation.",
        ],
        articles: [1, 2],
      },
      {
        id: "ballot",
        title: "How voting works",
        paragraphs: [
          "In ordinary multi-member districts, voters choose a list and may express up to three preferences for its candidates, excluding the lead candidate and subject to the gender rules for preferences. A vote marked only in the box for bonus-seat candidates shared by multiple lists is distributed among those lists in proportion to their district votes.",
        ],
        articles: [1, 2],
      },
      {
        id: "allocation",
        title: "How seats are allocated",
        paragraphs: [
          "Proportional seats are distributed among eligible lists and coalitions according to their votes. Allocation starts nationally in the Chamber and takes place on a regional basis in the Senate.",
          "The standard national thresholds for seat allocation are 3% for lists and 10% for coalitions, which must also include at least one qualifying list. The law provides further criteria for some coalition members and, where applicable, for regional support and linguistic minorities.",
          "Aosta Valley and Trentino-Alto Adige/Südtirol follow special territorial rules that retain single-member districts. The Overseas constituency has its own allocation.",
        ],
        articles: [1, 2, 6],
      },
    ],
  },
};
