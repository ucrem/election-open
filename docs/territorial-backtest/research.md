# Analisi esplorativa delle proiezioni comunali

Il protocollo di validazione originale e i suoi sette artefatti rimangono riproducibili. Questa analisi usa le stesse corrispondenze territoriali e tra liste. Aggiunge un secondo target preelettorale per la Camera, includendo il sondaggio Quorum/YouTrend pubblicato da Sky TG24 il 9 settembre 2022. L'onda comprende 1.000 interviste dal 7 al 9 settembre. La media a tre istituti usa la stessa finestra di 21 giorni e pesi proporzionali ai campioni dichiarati. Per le europee l’analisi usa anche il sondaggio Quorum/YouTrend pubblicato il 24 maggio 2024, con 1.604 interviste CAWI tra il 21 e il 22 maggio. Il vettore include tutte le liste nominate dal crosswalk e un residuo del 2,9%. Le prove con il risultato nazionale noto hanno funzione diagnostica. [Protocollo originale](protocol.md) · [Camera, Sky TG24](https://tg24.sky.it/politica/2022/09/09/sondaggi-politici-oggi-elezioni) · [Europee, Sky TG24](https://tg24.sky.it/politica/2024/05/24/sondaggi-politici-elezioni-europee) · [Quote europee, ANSA](https://www.ansa.it/sito/notizie/politica/2024/05/24/fdi-ha-7-punti-di-vantaggio-sul-pd-la-lega-ancora-sopra-fi_61a43f21-93c3-4235-ac7c-d6164e3fe4ea.html)

## Confronto

MAE comunale in punti percentuali, con 7.771 comuni per la Camera e 7.869 per le europee.

| Modello                            | Camera, due sondaggi | Camera, tre sondaggi | Camera, risultato noto | Europee, risultato noto | Europee, sondaggio |
| ---------------------------------- | -------------------: | -------------------: | ---------------------: | ----------------------: | -----------------: |
| A · Profilo storico                |                 6,46 |                 6,46 |                   6,46 |                    7,62 |               7,62 |
| B · Swing uniforme                 |                 3,09 |                 3,07 |                   2,70 |                    2,99 |               3,40 |
| B con vincoli nazionali            |                 3,09 |                 3,07 |                   2,62 |                    2,89 |               3,26 |
| C · IPF in uso                     |                 5,87 |                 5,85 |                   5,96 |                    6,52 |               6,52 |
| D · IPF, pseudovoto proporzionale  |                 2,90 |                 2,88 |                   2,46 |                    2,80 |               3,22 |
| E · IPF con profili storici        |                 2,89 |                 2,87 |                   2,44 |                    2,76 |               3,20 |
| F · Swing e regressione nazionale  |                 2,77 |                 2,75 |                   2,36 |                    2,69 |               3,12 |
| G · Shrinkage e limiti agli scarti |                 2,89 |                 2,87 |                   2,53 |                    2,90 |               3,36 |

Tutti i modelli usano gli stessi totali comunali di origine, perimetro e target all'interno di ciascuno scenario. A è il controllo storico. B sposta le quote con lo stesso scarto nazionale, azzera le quote negative e normalizza ciascun comune. Il suo scarto nazionale massimo è 0,163 punti per la Camera a due sondaggi e 1,169 punti per le europee con risultato noto. B con vincoli riapplica IPF alla stima di B. Per ogni variante IPF lo scarto massimo per lista è inferiore a 0,01 voti sul totale del perimetro. La differenza tra C e B rimane anche imponendo a B gli stessi vincoli di riga e colonna.

## Cause e sensibilità

C somma a ogni comune uno pseudovoto distribuito secondo il target. La quota iniziale di una lista assente dalla scheda storica cresce quindi in proporzione inversa ai voti comunali. D scala il contributo sul totale di voti validi di origine. Nel test Camera a due sondaggi, sotto 500 voti di origine, la MAE complessiva scende da 10,28 a 3,46 punti e la MAE delle nuove liste da 11,16 a 1,55. In C servono 14 iterazioni nei cinque scenari e in D ne servono da 7 a 8. Le soluzioni convergono entrambe secondo lo stesso criterio. La differenza si manifesta nella distribuzione territoriale del fit.

E combina il profilo proporzionale uniforme con profili storici aggregati. Per AVS usa Liberi e Uguali e Italia Europa Insieme alla Camera, La Sinistra ed Europa Verde alle europee. Per Noi Moderati e Unione Popolare usa rispettivamente Noi con l'Italia–UDC e Potere al Popolo. Alle europee usa anche la lista con +Europa per Stati Uniti d'Europa e la lista con Alternativa Popolare del 2019 per il simbolo del 2024. Queste relazioni servono a scegliere profili aggregati. La configurazione conserva separate le identità delle liste nel crosswalk e mostra anche una variante con profili più concentrati. [Deposito elettorale AVS](https://dait.interno.gov.it/documenti/trasparenza/POLITICHE_20220925/Documenti/65/%2865_progr_2_%29-programma_di_alleanza_verdi_e_sinistra_in_pdfa.pdf#page=1) · [Camera, componente Noi Moderati](https://www.camera.it/leg19/217?idGruppo=4153&idlegislatura=19) · [Potere al Popolo e Unione Popolare](https://poterealpopolo.org/notizie/news-e-media/2022/07/29/elezioni-2022-unione-popolare-con-de-magistris-capo-politico/) · [+Europa, Europee 2024](https://www.piueuropa.eu/europee_2024) · [Eligendo, liste di origine](https://elezionistorico.interno.gov.it/eligendo/opendata.php)

F combina 75% swing e 25% quota nazionale e riequilibra. G limita gli scarti locali al 95º percentile storico per lista, poi applica un fattore di affidabilità pari ai voti validi di origine divisi per i voti validi più 500 e riequilibra. I parametri sono impostati per confronti esplorativi, senza usare i risultati di destinazione per stimarli. Gli CSV riportano risultati per lista e regione e per fasce di voti validi di origine (sotto 500, 500–1.999, 2.000–9.999, almeno 10.000) e per rapporto osservato fra voti validi di destinazione e origine (sotto 0,80, 0,80–0,949, 0,95–1,049, almeno 1,05). Il rapporto descrive la variazione dei voti validi. L'analisi calcola anche l'affluenza come votanti su elettori iscritti, deduplicando i totali ripetuti per lista e sommando i collegi distinti dello stesso comune. Il CSV riporta le stesse fasce di ampiezza per gli elettori iscritti e cinque fasce di variazione dell'affluenza, con soglie a −15, −5, 0 e 5 punti. La copertura è di 7.770 comuni Camera e 7.869 europee. Il dato Camera 2018 di Sauze di Cesana riporta 290 votanti su 200 elettori e resta fuori dalle sole fasce basate sugli elettori. L'ampiezza demografica dei residenti richiede ancora un denominatore distinto.

Nella fascia con calo di affluenza da 5 a 15 punti, per la Camera con tre sondaggi la MAE comunale è 5,42 per l’IPF e 2,63 per F su 5.813 comuni. Per le europee con il sondaggio scende da 5,98 a 2,82 su 4.618 comuni. F ha MAE inferiore all’IPF e allo swing in tutte e cinque le fasce di affluenza in entrambi gli scenari. Le variazioni effettive di affluenza servono a leggere gli errori dopo il voto. I modelli mantengono i totali di origine. [Archivi elettorali del Ministero dell’Interno](https://elezionistorico.interno.gov.it/eligendo/opendata.php)

## Esito e riproduzione

L’esercizio sulle europee usa gli stessi parametri delle politiche. Con il target preelettorale, F ha la MAE comunale minore, 3,12 punti, e individua la prima lista nel 75,09% dei comuni eleggibili. L’IPF attuale ottiene 6,52 punti e il 44,87%. Il modello E ha la MAE ponderata per voti più bassa, 2,61 punti. Il risultato preelettorale si basa su una singola onda europea. Prima di scegliere un nuovo modello servono ulteriori prove temporali e un test specifico per il profilo di Futuro Nazionale. Restano aperte la copertura delle fonti storiche e la calibrazione di intervalli di incertezza.

```sh
python -m pipeline.research_territorial --inputs .local/backtest --output .local/research-replay --download
```

[Configurazione](research-config.json) · [Metriche dei modelli](research-models.csv) · [Metriche per lista](research-lists.csv) · [Fasce e regioni](research-subgroups.csv) · [Target nazionali](research-national.csv)

## Verifica su una tornata separata

Il test 2013 → 2018 usa i risultati comunali del Ministero armonizzati da Electio sulla stessa geografia 2021 e le intenzioni di voto Demos del 12–14 febbraio 2018. Il campione dichiarato è di 1.014 persone e il confronto comprende 7.816 comuni. Per F è rimasto il peso scelto in ricerca del 75% per lo swing e del 25% per il livello nazionale. Il test è fuori dalle tornate 2022 e 2024 usate per il confronto esplorativo. È retrospettivo e usa una sola onda preelettorale del 2018. [Demos](https://www.demos.it/2018/pdf/4677ap72_20180216.pdf#page=7) · [Electio 2013](https://electio-org.github.io/italia/elezioni/camera-2013/) · [Electio 2018](https://electio-org.github.io/italia/elezioni/camera-2018/)

| Corrispondenza tra liste                          | IPF in uso | Swing | Swing riequilibrato | Pseudovoto proporzionale |    F |
| ------------------------------------------------- | ---------: | ----: | ------------------: | -----------------------: | ---: |
| Solo liste con continuità identificata            |      11,60 |  4,88 |                4,85 |                     4,77 | 4,82 |
| Sensibilità con PdL come profilo geografico di FI |       8,91 |  4,65 |                4,65 |                     4,60 | 4,56 |

Le cifre sono MAE comunali in punti percentuali. Nella specifica principale D precede F. F ha un piccolo vantaggio medio sullo swing, ma identifica la prima lista nel 55,49% dei comuni eleggibili contro il 58,32% dello swing. La specifica con PdL prova una sensibilità a un legame storico documentato dall'evoluzione dei gruppi parlamentari. Le due sigle rimangono distinte e i dati aggregati non identificano trasferimenti individuali. [Camera, variazioni del 19 novembre 2013](https://www.camera.it/Leg17/1083)

Un secondo calcolo in aritmetica decimale ricalcola l'inizializzazione e il riequilibrio su tutti i comuni del test. Le quote sono finite e non negative. I totali comunali, provinciali e regionali riconciliano con il totale nazionale. Gli otto stress test spostano 2 o 5 punti fra Lega e M5S nei due crosswalk. L'errore comunale di F nella specifica principale varia fra 4,73 e 5,31 punti e il residuo nazionale rimane inferiore a 0,01 voti. [Configurazione](holdout-2018.json) · [Risultati completi](holdout-2018-results.json)

La ricerca sostiene un collaudo di F su dati indipendenti, con D e swing come confronti obbligati. La sensibilità al crosswalk, alle metriche e alle quote nazionali, insieme alla mancanza di un esito osservato per Futuro Nazionale, non supporta ancora l'adozione.

```sh
python -m pipeline.validate_territorial_candidate --inputs .local/backtest --output .local/backtest/holdout-2018-results.json --download
```

# Sensibilità del profilo di Futuro Nazionale

I cinque scenari usano le stesse quattro rilevazioni della fotografia del 2 dicembre 2026, gli stessi voti validi Camera 2022 per 7.822 comuni e lo stesso target nazionale del 6,27489106%. I digest dei quattro download sono registrati nel risultato. Il ricalcolo riproduce le quote comunali del profilo pubblicato entro l'arrotondamento a quattro decimali e conserva i target nazionali entro 0,01 voti.

| Profilo iniziale                                           | 5°–95° percentile comunale | Comuni con meno di 500 voti validi |
| ---------------------------------------------------------- | -------------------------: | ---------------------------------: |
| Stesso numero di pseudovoti in ogni comune                 |                2,55–68,71% |                       38,39–82,82% |
| Pseudovoti proporzionali ai voti validi                    |                 6,05–6,66% |                         5,95–6,73% |
| Media dei voti 2022 di FdI e Lega, profilo pubblicato      |                3,59–10,36% |                        3,42–10,93% |
| Metà profilo FdI/Lega e metà proporzionale                 |                 5,01–8,42% |                         4,93–8,76% |
| Swing con base storica zero e regressione nazionale al 25% |                 6,21–6,28% |                         6,18–6,29% |

Per i primi quattro scenari i profili iniziali hanno la stessa massa complessiva. Il bilanciamento con gli altri target fa variare localmente anche la soluzione inizializzata con una quota uniforme. L'esperimento mostra quanto cambia il risultato sostituendo una sola assunzione iniziale. I percentili descrivono la dispersione tra comuni, senza interpretazione probabilistica. Il profilo FdI/Lega è riproducibile con i voti ufficiali e resta un'ipotesi geografica. Per Futuro Nazionale mancano risultati comunali osservati con cui misurare l'errore dei cinque scenari e dati individuali con cui studiare i flussi.

Riproduzione su una copia locale dei quattro asset italiani del manifest `4ca1b51e…` con `python -m pipeline.compare_futuro_profiles <snapshot> --check`. Il [risultato](futuro-profile-scenarios.json) contiene anche gli scarti per provincia, regione e comuni con almeno 5.000 voti validi. [Manifest della fotografia](https://www.electionopen.com/publication/it/4ca1b51ec5fa3ac948ce788671c29b4561a3f575dcd0fc2b5c5678dd7b26d9cb/)

## Proposta per la prossima revisione metodologica

| Tornata e specifica                            | MAE comunale D / F | MAE ponderata D / F | MAE provincia D / F | MAE regione D / F | MAE nuove liste D / F | Prima lista D / F |
| ---------------------------------------------- | -----------------: | ------------------: | ------------------: | ----------------: | --------------------: | ----------------: |
| Camera 2018, corrispondenze strette            |        4,77 / 4,82 |         4,12 / 4,13 |         3,87 / 3,86 |       3,95 / 3,76 |           3,34 / 3,40 |   73,18% / 55,49% |
| Camera 2018, PdL come profilo geografico di FI |        4,60 / 4,56 |         4,00 / 3,76 |         3,77 / 3,55 |       3,72 / 3,36 |           2,67 / 2,78 |   70,07% / 52,30% |
| Camera 2022, tre sondaggi                      |        2,88 / 2,75 |         2,47 / 2,32 |         2,02 / 1,93 |       1,95 / 1,80 |           1,24 / 1,16 |   51,00% / 61,11% |
| Europee 2024, un sondaggio                     |        3,22 / 3,12 |         2,64 / 2,67 |         2,40 / 2,41 |       2,37 / 2,34 |           1,47 / 1,40 |   69,04% / 75,09% |

Tutte le MAE sono in punti percentuali. Sotto 500 voti validi di origine, la MAE comunale D / F è 3,45 / 3,24 per la Camera 2022 e 4,01 / 3,69 per le europee 2024. Sopra o a 10.000 voti è 2,27 / 2,11 e 2,52 / 2,52 rispettivamente. Nella fascia di calo effettivo di affluenza da 5 a 15 punti è 2,74 / 2,63 e 2,88 / 2,82. L'affluenza osservata serve a stratificare gli errori. Nessun modello prevede quanti voteranno. Nel test 2018 l'analisi usa i voti validi sulla geografia armonizzata e la comparabilità dell'affluenza richiede una verifica a parte. Entrambi i modelli conservano i target nazionali entro 0,01 voti. [Fasce](research-subgroups.csv) · [Confronti](research-models.csv) · [Tornata 2018](holdout-2018-results.json)

**Decisione proposta.** Conservare C soltanto durante la revisione e lo staging, perché il difetto del seme costante è riprodotto su tre tornate. Portare D a una revisione per la correzione conservativa. D cambia il peso del seme in proporzione ai voti validi e conserva lo stesso riequilibrio. F introduce in più swing, azzeramento delle quote negative, normalizzazione e una combinazione 75/25. Offre vantaggi su più misure nel 2022 e sul riconoscimento della prima lista alle europee, con risultati misti nelle altre specifiche. Tenere F in anteprima reversibile e mantenere congelato il 75/25. Una nuova prova temporale, più onde preelettorali per tornata e un riscontro esplicito sulle nuove liste sono condizioni per rivalutarne l'adozione. Usare ancora D e swing come controlli e conservare entrambi i crosswalk pubblicati. [Configurazione congelata](research-config.json) · [Candidata F](https://github.com/ucrem/election-open/pull/34)

**Liste prive di storia comparabile.** La differenza fra quota nazionale rilevata e profilo locale ipotetico ha conseguenze anche per le altre liste. Con lo stesso target del 6,27%, aggiungere il profilo FdI/Lega a D sposta in media FdI di 0,62 punti fra comuni e di 0,37 fra province, con 1,69 punti al 95º percentile degli scarti comunali assoluti. Per il PD gli scarti medi sono 0,35 e 0,24. Eliminare soltanto il profilo da C riattiva l'effetto del seme costante: lo scarto medio di FdI sale a 16,22 punti sotto 500 voti validi. Tutte le comparazioni vincolano gli stessi totali comunali e nazionali. Gli scarti misurano la sensibilità a un'ipotesi, senza probabilità associate. I voti aggregati del 2022 non documentano passaggi individuali.

Per una lista senza profilo direttamente verificabile, pubblicare la quota nazionale dichiarata come tale e sospendere la stima comunale puntuale, inclusi vincitore e confronto locale dove dipendono da quella quota. Un livello provinciale o regionale richiede evidenza a quel livello. Se la correzione D viene approvata, usare il profilo proporzionale come base tecnica neutra per il riequilibrio, dichiararne il ruolo e verificare quanto cambia la graduatoria delle altre liste prima di mostrare una stima locale. Un profilo di partiti esistenti richiede evidenza esterna di validità territoriale e una prova esplicita degli effetti sulle altre liste. [Risultati per lista e livello](futuro-profile-scenarios.json)
