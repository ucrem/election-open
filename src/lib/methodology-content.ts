import type { Locale } from "./messages";

const en = {
  description:
    "How ElectionOpen turns published polls and official election results into the figures, charts and maps you see on the site.",
  index: "On this page",
  sections: {
    sources: "Sources and coverage",
    "polling-average": "National polling average",
    "polling-trends": "Trends and changes",
    maps: "Electoral maps",
    seats: "Seats and coalitions",
    downloads: "Data and verification",
  },
  dataAcquired: "National polls retrieved on",
  sourcesIntro:
    "The archive records the pollster, commissioner, fieldwork dates, publication date and sample size. Each survey identifies its direct publication or official deposit. Validated direct publications enter the averages and are linked to the deposit once it is found.",
  officialSources: {
    polls: {
      title: "Official polling archive",
      detail: "Presidency of the Council of Ministers · survey reports",
    },
    parties: {
      title: "Political party register",
      detail: "Italian Parliament · registered names and statutes",
    },
    elections: {
      title: "2022 general election",
      detail: "Ministry of the Interior · official municipal results",
    },
    boundaries: {
      title: "Administrative boundaries",
      detail: "Istat · municipal, provincial and regional geography",
    },
  },
  averageIntro:
    "The figures describe national voting intentions among respondents who expressed a choice. The average includes separately reported and identifiable parties and lists, including Alleanza Verdi e Sinistra as one option. Unmatched joint lists, coalition totals, abstentions and undecided responses remain separate.",
  orientation:
    "ElectionOpen assigns political alignments using documents that describe a party’s identity or its stated political position. The party directory links to each document. For this breakdown, we group each poll’s complete list ballot, normalise it to 100% and weight it by the declared sample size. We require at least two pollsters. Residual categories and options without a classification valid at the time of fieldwork are unclassified.",
  orientationOngoing: "current classification",
  unexpressedAverage:
    "The average without a stated voting choice uses the combined share of undecided respondents and abstainers on the full sample. For the SWG series for TG La7, we use the reported share who do not state a choice in the routine party-vote question. We take the latest eligible survey per pollster within the same 21-day window, weight by sample size and require at least two pollsters.",
  steps: [
    "Keep polls published by the calculation date with fieldwork ending during the preceding 21 days, including that date.",
    "Take the most recent eligible survey from each pollster. For each party, use the surveys that give it a separate figure.",
    "Multiply each reported share by the survey’s declared full sample size, add the products and divide by the sum of those sample sizes.",
  ],
  averageLimits:
    "The result is a descriptive average of the available polls. Weights depend solely on the reported sample sizes. Pollster effects, sampling design and survey overlap can affect the result.",
  exampleTitle: "Worked example",
  exampleNumerator: "Weighted sum",
  exampleContribution: "Share × sample",
  exampleDenominator: "Total sample",
  exampleResult: "Shown on the site",
  exampleExplanation:
    "The table lists the surveys behind this average. Follow the source links or download the input file to reproduce the calculation.",
  examplePrecision:
    "The calculation keeps full precision. The published average is rounded to one decimal place.",
  trendsIntro:
    "The main comparison and the sparklines in the polling average list cover the same 12 months by default. Each point is a rolling average calculated on a publication date. Lines connect the estimates that are available, and the data table shows which points have a value.",
  trendsChanges:
    "The 30-day chart compares the latest average with the average recalculated 30 days earlier. The changes beside the polling average rows compare the two latest distinct averages, in percentage points.",
  trendsCoverage:
    "The pollster comparison shows individual survey figures, with their dates. The monthly chart counts published reports in the 12-month archive. Its first and last months may be partial.",
  projection:
    "The projection starts from municipal list votes in 2022 and adjusts the local profiles to the national polling view selected on the homepage. It weights every selected poll by sample size, groups lists for which a common territorial baseline is available, and retains other lists in a residual category. It preserves 2022 municipal vote totals as weights. Regions and provinces aggregate the fitted municipal totals. The colour represents the political orientation of the leading list.",
  territorial:
    "This view uses directly published local polls where available. Each area uses the most recent eligible local survey and shows its fieldwork dates. Grey areas have no poll in the selected geographic level.",
  results:
    "This view shows official Chamber of Deputies list votes from September 2022, aligned to Istat administrative boundaries dated 1 January 2026. Valle d’Aosta has no comparable list vote in this dataset and is left without a list-vote projection.",
  seatModel:
    "The seat simulator is a nationwide proportional scenario. It starts with the same national shares as the map. It allocates each list’s integer seat quota, then assigns the remaining seats in order of largest fractional remainder. The scenario uses 400 Chamber seats or 200 elected Senate seats and applies no constituency or coalition rules.",
  coalition:
    "The bonus scenario uses the coalition shares shown at the top of the selected homepage view. It applies the same estimates to both chambers to illustrate the vote requirements under Law no. 180/2026. A residual share large enough to lead makes the scenario indeterminate.",
  coalitionRounding:
    "The threshold check uses unrounded estimates. These point estimates carry polling uncertainty.",
  lawGuide: "Read the electoral law guide",
  officialLaw: "Official text of Law no. 180/2026",
  parliamentSeats: "Chamber of Deputies · chamber sizes",
  downloadsIntro:
    "Download the datasets used on the site. Official surveys include archive identifiers and SHA-256 checksums. Direct publications include the source URL and the date of validation.",
  downloads: {
    national: "Current national polls",
    history: "Historical national polls",
    territorial: "Territorial polls",
    projection: "Archived projection and municipal boundaries",
    projectionBaseline: "Municipal list-vote counts used by the projection",
    results: "Official 2022 results, processed",
    parties: "Political party register",
  },
  demoTitle: "Demonstration data",
  demoDescription:
    "The demonstration polling workspace uses fictional input to show how the charts and the data pipeline work. Its dataset is labelled synthetic.",
  json: "Download JSON",
};

const it: typeof en = {
  description:
    "Come ElectionOpen trasforma i sondaggi pubblicati e i risultati elettorali ufficiali nei numeri, nei grafici e nelle mappe del sito.",
  index: "In questa pagina",
  sections: {
    sources: "Fonti e copertura",
    "polling-average": "Media nazionale dei sondaggi",
    "polling-trends": "Andamento e variazioni",
    maps: "Mappe elettorali",
    seats: "Seggi e coalizioni",
    downloads: "Dati e verifica",
  },
  dataAcquired: "Sondaggi nazionali acquisiti il",
  sourcesIntro:
    "Per ogni sondaggio riportiamo istituto, committente, date delle interviste e di pubblicazione, campione e fonte. Le pubblicazioni dirette entrano nelle medie dopo la validazione e vengono collegate al deposito ufficiale quando è disponibile.",
  officialSources: {
    polls: {
      title: "Archivio ufficiale dei sondaggi",
      detail: "Presidenza del Consiglio dei ministri · rapporti depositati",
    },
    parties: {
      title: "Registro dei partiti politici",
      detail: "Parlamento italiano · denominazioni e statuti",
    },
    elections: {
      title: "Elezioni politiche 2022",
      detail: "Ministero dell’Interno · risultati ufficiali per comune",
    },
    boundaries: {
      title: "Confini amministrativi",
      detail: "Istat · comuni, province e regioni",
    },
  },
  averageIntro:
    "Le percentuali descrivono le intenzioni di voto nazionali di chi ha espresso una scelta. La media comprende partiti e liste rilevati e identificati separatamente, incluso AVS come lista unica. Restano separati le liste congiunte senza corrispondenza, i totali di coalizione, gli astenuti e gli indecisi.",
  orientation:
    "ElectionOpen assegna le collocazioni politiche a partire da documenti che descrivono l’identità o la linea dichiarata di un partito. Le schede dei partiti riportano i documenti usati. Per questo riepilogo raggruppiamo le liste di ogni rilevazione, riportiamo il totale al 100% e ponderiamo per il campione dichiarato. Servono almeno due istituti. Le voci residuali e le liste prive di una collocazione valida alla data della rilevazione restano non attribuite.",
  orientationOngoing: "classificazione corrente",
  unexpressedAverage:
    "Per stimare la quota di chi non esprime una scelta di voto usiamo il dato complessivo di indecisi e astenuti sul totale degli intervistati. Nella serie SWG per il TG La7 usiamo la voce «Non si esprime» del quesito abituale sul voto di lista. Prendiamo il sondaggio idoneo più recente per istituto nella stessa finestra di 21 giorni, ponderiamo per dimensione del campione e richiediamo almeno due istituti.",
  steps: [
    "Consideriamo i sondaggi già pubblicati alla data del calcolo, con interviste concluse nei 21 giorni fino a quella data inclusa.",
    "Prendiamo la rilevazione più recente di ogni istituto che rispetta questi requisiti. Per ogni partito usiamo le rilevazioni che lo riportano separatamente.",
    "Moltiplichiamo ogni quota per il campione complessivo dichiarato, sommiamo i prodotti e dividiamo per la somma dei campioni utilizzati.",
  ],
  averageLimits:
    "Il risultato è una media descrittiva dei sondaggi disponibili. I pesi dipendono solo dalle dimensioni dei campioni dichiarati. Le differenze fra istituti, il disegno campionario e la sovrapposizione delle interviste possono influire sul risultato.",
  exampleTitle: "Esempio di calcolo",
  exampleNumerator: "Somma ponderata",
  exampleContribution: "Quota × campione",
  exampleDenominator: "Campione totale",
  exampleResult: "Valore mostrato sul sito",
  exampleExplanation:
    "La tabella riporta le rilevazioni da cui si ottiene questa media. Puoi consultare le fonti e rifare il calcolo scaricando il file dei dati.",
  examplePrecision:
    "Il calcolo conserva la precisione originale. La media pubblicata è arrotondata a un decimale.",
  trendsIntro:
    "Il grafico principale e i mini-grafici nella lista delle medie coprono per impostazione iniziale gli stessi 12 mesi. Ogni punto è una media mobile calcolata in una data di pubblicazione. Le linee collegano le stime disponibili. La tabella mostra per quali punti è disponibile un valore.",
  trendsChanges:
    "Il grafico a 30 giorni confronta l’ultima media con quella ricalcolata 30 giorni prima. Le variazioni accanto alle percentuali nelle righe confrontano le ultime due medie distinte, in punti percentuali.",
  trendsCoverage:
    "Il confronto fra istituti riporta i valori e le date delle singole rilevazioni. Il grafico mensile conta i rapporti pubblicati nell’archivio dei 12 mesi. Il primo e l’ultimo mese possono essere parziali.",
  projection:
    "La stima parte dai voti di lista nei comuni nel 2022 e adatta i profili locali alla base nazionale selezionata in Home. Il modello pondera ogni rilevazione selezionata per campione, raggruppa le liste per cui è disponibile una base territoriale comune e conserva le altre nel residuo. Mantiene come pesi i totali dei voti comunali del 2022. Province e regioni aggregano le stime comunali. Il colore rappresenta l’orientamento della lista in testa.",
  territorial:
    "Questa vista usa i sondaggi locali pubblicati, dove disponibili. Ogni area mostra la rilevazione locale più recente disponibile con le date delle interviste. Le aree grigie sono prive di rilevazioni per il livello geografico selezionato.",
  results:
    "Questa vista mostra i voti ufficiali di lista della Camera di settembre 2022, allineati ai confini amministrativi Istat del 1° gennaio 2026. Per la Valle d’Aosta il dataset non contiene un voto di lista confrontabile e la proiezione di lista è assente.",
  seatModel:
    "Il simulatore applica uno scenario proporzionale nazionale. Parte dalle stesse quote nazionali della mappa. Assegna la parte intera dei seggi spettanti a ciascuna lista e distribuisce quelli rimasti in ordine di resto decimale. Lo scenario usa 400 seggi per la Camera o 200 senatori elettivi e prescinde dalle regole sui collegi e sulle coalizioni.",
  coalition:
    "Lo scenario del premio usa le quote delle coalizioni mostrate in alto nella vista selezionata in Home. Applica le stesse stime a entrambe le Camere per illustrare i requisiti di voto previsti dalla legge 180/2026. Un residuo che potrebbe arrivare primo rende lo scenario indeterminato.",
  coalitionRounding:
    "La verifica della soglia usa le stime prima dell’arrotondamento. Alle stime puntuali si applica l’incertezza dei sondaggi.",
  lawGuide: "Leggi la guida alla legge elettorale",
  officialLaw: "Testo ufficiale della legge n. 180/2026",
  parliamentSeats: "Camera dei deputati · composizione delle Camere",
  downloadsIntro:
    "Scarica i dataset usati dal sito. Per i depositi ufficiali trovi il numero e l’impronta SHA-256 del documento. Per le pubblicazioni dirette trovi l’indirizzo della fonte e la data di validazione.",
  downloads: {
    national: "Sondaggi nazionali correnti",
    history: "Storico dei sondaggi nazionali",
    territorial: "Sondaggi territoriali",
    projection: "Proiezione archiviata e confini comunali",
    projectionBaseline: "Voti di lista comunali usati nella proiezione",
    results: "Risultati ufficiali 2022 elaborati",
    parties: "Registro dei partiti politici",
  },
  demoTitle: "Dati dimostrativi",
  demoDescription:
    "L’area dimostrativa usa dati fittizi per mostrare come funzionano i grafici e il flusso di elaborazione. Il file è contrassegnato come sintetico.",
  json: "Scarica JSON",
};

export const methodologyContent: Record<Locale, typeof en> = { en, it };
