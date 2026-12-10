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
  school: { it: "Istruzione e ricerca", en: "Education and research" },
  housing: { it: "Casa", en: "Housing" },
  security: { it: "Sicurezza e giustizia", en: "Security and justice" },
  institutions: { it: "Istituzioni", en: "Institutions" },
  welfare: { it: "Welfare e famiglie", en: "Welfare and families" },
  foreign: { it: "Esteri e difesa", en: "Foreign policy and defence" },
  industry: { it: "Imprese e industria", en: "Business and industry" },
  transport: { it: "Trasporti", en: "Transport" },
  infrastructure: { it: "Infrastrutture", en: "Infrastructure" },
  migration: {
    it: "Immigrazione e cittadinanza",
    en: "Migration and citizenship",
  },
};

export const economyTopicCopy = {
  it: "Economia e fisco",
  en: "Economy and tax",
} satisfies Record<Locale, string>;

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

export const programScopeDescription: Record<
  ProgramScope,
  Record<Locale, string>
> = {
  party: { it: "Proposte per tema", en: "Proposals by topic" },
  coalition: {
    it: "Accordi e lavori in corso",
    en: "Agreements and ongoing talks",
  },
  government: { it: "Impegni e attuazione", en: "Commitments and progress" },
  archive: { it: "Documenti delle politiche", en: "Election documents" },
};

export const programCopy = {
  it: {
    discussionIntro: "Il tema",
    discussionPositions: "Chi propone cosa",
    discussionOutcome: "Stato del confronto",
    italy: "Italia",
    title: "Programmi elettorali",
    subtitle:
      "Cosa propongono i partiti, a che punto sono le coalizioni e quali misure ha adottato il Governo.",
    comparison: "Confronta i partiti",
    backToProposals: "Torna alle proposte",
    addParty: "Aggiungi un partito",
    removeParty: "Rimuovi il terzo partito",
    download: "Scarica il catalogo",
    overview: "Catalogo dei programmi",
    allTopics: "Tutti i temi",
    allActors: "Tutti i soggetti",
    topic: "Tema",
    actor: "Soggetto",
    filters: "Filtri",
    allStatuses: "Tutti gli stati",
    status: "Stato",
    count: "schede",
    empty: "Nessuna voce corrisponde ai filtri.",
    emptyAlignment: "Nessuna proposta nel catalogo per questo gruppo.",
    noPartyProposals: "Nessuna proposta verificata nel catalogo.",
    territorialProposal: "Proposta territoriale",
    jointList: "Proposte della lista comune",
    closeProposal: "Chiudi dettaglio",
    partyOrder:
      "Partiti ordinati per media dei sondaggi. In ordine alfabetico se la media manca.",
    explanation: "In sintesi",
    source: "Fonti originali",
    checked: "Verificato il",
    comparisonTitle: "Confronto tra partiti",
    comparisonCaption: "Le posizioni dei partiti sullo stesso tema",
    noEvidence:
      "Non abbiamo ancora una scheda per questo partito sul tema selezionato.",
    related: "Proposte presentate insieme",
    partiesTitle: "Proposte dei partiti",
    partiesCaption:
      "Partiti e liste con attività documentata negli ultimi 12 mesi",
    activityChecked: "Ultima verifica dell’attività",
    activitySources: "Fonti sull’attività dei partiti (JSON)",
    coalitionsTitle: "Accordi e programmi comuni",
    coalitionsCaption: "Proposte ai tavoli e posizioni documentate",
    governmentTitle: "Attuazione del programma di Governo",
    governmentCaption: "Governo Meloni · XIX legislatura",
    timeline: "Cronologia e fonti",
    archive: "Politiche del 25 settembre 2022",
    reading: "Metodologia dei programmi",
    catalogChecked: "Ultimo aggiornamento del catalogo il",
    officialArchive: "Programmi depositati per le politiche 2022",
    archiveCaption: "Programmi e accordi della consultazione",
    more: "Mostra tutte le schede",
    less: "Mostra meno",
    methodology:
      "Il catalogo riporta le fonti e lo stato delle proposte. La scheda Governo confronta gli impegni dichiarati con gli atti adottati e, quando disponibili, con i risultati osservati.",
    coalitionNotice:
      "Apri una scheda per vedere le proposte dei partiti, le fonti e lo stato del confronto. Le schede della manovra riguardano il bilancio 2027.",
    registryFilter: "Schede collegate al partito",
    showAll: "Mostra tutto",
  },
  en: {
    discussionIntro: "The issue",
    discussionPositions: "Who proposes what",
    discussionOutcome: "Where the talks stand",
    italy: "Italy",
    title: "Election programs",
    subtitle:
      "What parties propose, how coalition agreements are progressing, and which measures the government has adopted.",
    comparison: "Compare parties",
    backToProposals: "Back to proposals",
    addParty: "Add a party",
    removeParty: "Remove third party",
    download: "Download the catalog",
    overview: "Program catalog",
    allTopics: "All topics",
    allActors: "All organisations",
    topic: "Topic",
    actor: "Organisation",
    filters: "Filters",
    allStatuses: "All statuses",
    status: "Status",
    count: "entries",
    empty: "No entries match the filters.",
    emptyAlignment: "The catalog has no proposals for this group.",
    noPartyProposals: "The catalog has no verified proposal for this party.",
    territorialProposal: "Territorial proposal",
    jointList: "Joint list proposals",
    closeProposal: "Close details",
    partyOrder:
      "Parties are ordered by polling average, then alphabetically when an average is unavailable.",
    explanation: "In brief",
    source: "Original sources",
    checked: "Checked on",
    comparisonTitle: "Party comparison",
    comparisonCaption: "Compare party positions on the same topic",
    noEvidence:
      "The catalog has no entry for this party on the selected topic yet.",
    related: "Joint proposals",
    partiesTitle: "Party proposals",
    partiesCaption:
      "Parties and lists with documented activity in the past 12 months",
    activityChecked: "Party activity last checked on",
    activitySources: "Sources on party activity (JSON)",
    coalitionsTitle: "Joint agreements and programs",
    coalitionsCaption: "Proposals and documented positions",
    governmentTitle: "Government program progress",
    governmentCaption: "Meloni government · 19th Parliament",
    timeline: "Timeline and sources",
    archive: "25 September 2022 general election",
    reading: "Program methodology",
    catalogChecked: "Latest catalogue update on",
    officialArchive: "Official programme filings for the 2022 election",
    archiveCaption: "Programs and agreements from the election",
    more: "Show all entries",
    less: "Show fewer",
    methodology:
      "The catalog tracks proposal statuses and their sources. The Government tab compares stated commitments with adopted measures and, where available, observed results.",
    coalitionNotice:
      "Open an entry to see each party’s proposals, the sources and where the talks stand. Entries marked ‘Budget’ concern the 2027 budget bill.",
    registryFilter: "Entries linked to this party",
    showAll: "Show all",
  },
} as const;

export const governmentChapters = [
  {
    it: "Europa, alleanze e politica estera",
    en: "Europe, alliances and foreign policy",
  },
  {
    it: "Infrastrutture e risorse europee",
    en: "Infrastructure and EU funding",
  },
  {
    it: "Istituzioni, giustizia e pubblica amministrazione",
    en: "Institutions, justice and public administration",
  },
  { it: "Fisco", en: "Tax" },
  { it: "Famiglia e natalità", en: "Families and birth rates" },
  { it: "Sicurezza e immigrazione", en: "Security and migration" },
  { it: "Tutela della salute", en: "Healthcare" },
  { it: "Lavoro, imprese ed economia", en: "Jobs, business and the economy" },
  { it: "Stato sociale", en: "Social welfare" },
  {
    it: "Made in Italy, cultura e turismo",
    en: "Made in Italy, culture and tourism",
  },
  { it: "Autosufficienza energetica", en: "Energy self-sufficiency" },
  { it: "Ambiente", en: "Environment" },
  { it: "Agricoltura", en: "Agriculture" },
  { it: "Scuola, università e ricerca", en: "Education and research" },
  { it: "Giovani, sport e sociale", en: "Youth, sport and community" },
] as const;

export const governmentProgressCopy = {
  fulfilled: { it: "Attuato", en: "Delivered" },
  in_progress: { it: "In corso", en: "In progress" },
  no_action_found: {
    it: "Nessun intervento specifico riscontrato",
    en: "No specific action found",
  },
  not_delivered: { it: "Non attuato", en: "Not delivered" },
} as const;

export const governmentColumnCopy = {
  fulfilled: governmentProgressCopy.fulfilled,
  in_progress: governmentProgressCopy.in_progress,
  no_action_found: governmentProgressCopy.not_delivered,
};

export const governmentCopy = {
  it: {
    basis:
      "Il monitoraggio segue i 15 capitoli dell’accordo quadro del 2022 e le dichiarazioni presentate alle Camere per la fiducia. Le schede riuniscono gli impegni collegati e i relativi riscontri.",
    agreement: "Accordo quadro 2022",
    speech: "Dichiarazioni programmatiche",
    official: "Monitoraggio istituzionale",
    methodology: "Come vengono assegnati gli stati",
    criteria:
      "Attuato significa che la misura promessa è stata resa applicabile o che il risultato promesso è documentato. Per un impegno generale di rafforzamento, conta l’attivazione di una misura che lo realizza concretamente. Se l’impegno è introdurre un contributo, conta che le persone ammesse possano richiederlo. In corso comprende le promesse realizzate solo in parte e le misure che richiedono ancora un atto per applicarsi. La durata delle misure è indicata nella scheda.",
    allChapters: "Tutti i capitoli",
    chapter: "Capitolo del programma",
    pledge: "Impegno dichiarato",
    assessment: "Cosa è stato fatto",
    remaining: "Cosa manca",
    temporary: "Con misure a termine",
    otherDelivered: "Altri impegni attuati",
    renewal: "Scadenze e proroghe",
    empty: "Nessun impegno corrisponde ai filtri.",
  },
  en: {
    basis:
      "The review follows the 15 chapters of the 2022 coalition agreement and the policy statement presented to Parliament for the confidence vote. Entries bring together related commitments and their evidence.",
    agreement: "2022 coalition agreement",
    speech: "Government policy statement",
    official: "Official monitoring",
    methodology: "How statuses are assigned",
    criteria:
      "Delivered means that the promised measure took effect or that the promised result is documented. A general pledge to strengthen a policy is delivered when a measure that directly advances it takes effect. For a pledge to introduce a grant, the milestone is that eligible people can apply. In progress includes partially delivered pledges and measures that still require an act before they can apply. The card indicates the duration of time-limited measures.",
    allChapters: "All chapters",
    chapter: "Program chapter",
    pledge: "Stated commitment",
    assessment: "What has been done",
    remaining: "What is still needed",
    temporary: "Includes time-limited measures",
    otherDelivered: "Other delivered commitments",
    renewal: "Expiry and extensions",
    empty: "No commitments match the filters.",
  },
} as const;
