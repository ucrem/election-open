import type { Locale } from "@/lib/messages";
import type {
  ProgramScope,
  ProgramStatus,
  ProgramTopic,
} from "@/lib/program-catalog";

export const programTopicsCopy: Record<ProgramTopic, Record<Locale, string>> = {
  health: { it: "Sanità", en: "Healthcare" },
  work: { it: "Lavoro e pensioni", en: "Jobs and pensions" },
  tax: { it: "Fisco", en: "Tax" },
  energy: { it: "Energia e ambiente", en: "Energy and environment" },
  school: { it: "Scuola e ricerca", en: "Education and research" },
  housing: { it: "Casa", en: "Housing" },
  security: { it: "Sicurezza e giustizia", en: "Security and justice" },
  institutions: { it: "Istituzioni", en: "Institutions" },
  welfare: { it: "Welfare e famiglie", en: "Welfare and families" },
  foreign: { it: "Esteri e difesa", en: "Foreign policy and defence" },
  industry: { it: "Imprese e industria", en: "Business and industry" },
  transport: { it: "Trasporti", en: "Transport" },
};

export const programStatusCopy: Record<
  ProgramStatus,
  Record<Locale, string>
> = {
  announced: { it: "Annunciato", en: "Announced" },
  developing: { it: "In definizione", en: "In development" },
  unverified: { it: "Da verificare", en: "Pending verification" },
  position: { it: "Priorità dichiarata", en: "Stated priority" },
  proposal: { it: "Proposta pubblicata", en: "Published proposal" },
  party_vote: { it: "Consultazione del partito", en: "Party consultation" },
  partial: { it: "Documento parziale", en: "Partial document" },
  bill: { it: "Proposta parlamentare", en: "Parliamentary proposal" },
  in_force: { it: "Norma in vigore", en: "Law in force" },
  implementation: {
    it: "Attuazione documentata",
    en: "Implementation documented",
  },
  observed: { it: "Dati osservati", en: "Observed data" },
  deposited: {
    it: "Depositato al Viminale",
    en: "Filed with the Interior Ministry",
  },
  historical: { it: "Documento storico", en: "Historical document" },
};

export const programScopeCopy: Record<ProgramScope, Record<Locale, string>> = {
  party: { it: "Partiti", en: "Parties" },
  coalition: { it: "Coalizioni", en: "Coalitions" },
  government: { it: "Governo", en: "Government" },
  archive: { it: "Archivio 2022", en: "2022 archive" },
};

export const programCopy = {
  it: {
    italy: "Italia",
    title: "Programmi elettorali",
    subtitle:
      "Le proposte per le prossime politiche e gli impegni del Governo, con le fonti originali.",
    comparison: "Confronta per tema",
    download: "Scarica il catalogo",
    overview: "Catalogo dei programmi",
    allTopics: "Tutti i temi",
    allActors: "Tutti i soggetti",
    topic: "Tema",
    actor: "Soggetto",
    document: "Documento o proposta",
    count: "voci",
    empty: "Nessuna voce corrisponde ai filtri.",
    clear: "Rimuovi i filtri",
    record: "Scheda della fonte",
    source: "Fonti originali",
    checked: "Verificato il",
    comparisonTitle: "Confronta le proposte",
    selectActor: "Scegli un partito",
    noEvidence: "Fonte da verificare per questo tema.",
    related: "Proposte presentate insieme",
    next: "Prossime politiche",
    legislature: "XIX legislatura",
    archive: "Politiche del 25 settembre 2022",
    reading: "Metodologia dei programmi",
    previous: "Precedenti",
    following: "Successive",
    methodology:
      "Gli stati descrivono i documenti e gli atti riscontrati. Per le misure di governo, gli indicatori osservati riportano periodo e fonte. La scheda distingue l’adozione di un atto dai suoi effetti.",
    coalitionNotice:
      "I tavoli e le proposte comuni documentano il confronto fra i partiti. Il collegamento elettorale verrà indicato sulla base della dichiarazione depositata.",
    registryFilter: "Schede collegate al partito",
    showAll: "Mostra tutto",
    dateUnknown: "Data del documento da verificare",
  },
  en: {
    italy: "Italy",
    title: "Election programs",
    subtitle:
      "Proposals for the next general election and government commitments, with original sources.",
    comparison: "Compare by topic",
    download: "Download the catalog",
    overview: "Program catalog",
    allTopics: "All topics",
    allActors: "All organisations",
    topic: "Topic",
    actor: "Organisation",
    document: "Document or proposal",
    count: "entries",
    empty: "No entries match the filters.",
    clear: "Clear filters",
    record: "Source details",
    source: "Original sources",
    checked: "Checked on",
    comparisonTitle: "Compare proposals",
    selectActor: "Choose a party",
    noEvidence: "Evidence for this topic is still being checked.",
    related: "Joint proposals",
    next: "Next general election",
    legislature: "19th Parliament",
    archive: "25 September 2022 general election",
    reading: "Program methodology",
    previous: "Previous",
    following: "Next",
    methodology:
      "Statuses describe the documents and acts found in the sources. Government measures list the observation period and source for each indicator. Each entry distinguishes adoption from outcomes.",
    coalitionNotice:
      "Working groups and joint proposals document discussions among parties. Electoral affiliations will be recorded from the declarations filed for the election.",
    registryFilter: "Entries linked to this party",
    showAll: "Show all",
    dateUnknown: "Document date to be verified",
  },
} as const;
