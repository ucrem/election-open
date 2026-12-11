# Riscontro degli iter parlamentari · 10 dicembre 2026

La baseline della XIX legislatura nel perimetro del Governo comprende 381 leggi e 638 eventi. La candidata comprende 641 eventi. Per 256 leggi il dataset registra eventi in entrambi i rami. I voti finali sono presenti in entrambi i rami per 202 leggi, solo alla Camera per 156, solo al Senato per 11. Le 12 rimanenti hanno almeno un altro evento documentato. Questi sono conteggi del dataset, da confrontare con gli iter ufficiali. [Copertura per legge](coverage-by-law.csv) · [Registro degli eventi](events.csv)

| Ramo   | Voti finali | Letture | Commissione | Fiducia | Alzata di mano | Totale |
| ------ | ----------: | ------: | ----------: | ------: | -------------: | -----: |
| Camera |         359 |       0 |          17 |       3 |              0 |    379 |
| Senato |         213 |      35 |           9 |       1 |              4 |    262 |

## Verifiche svolte

L'indice elettronico della Camera acquisito per i cinque anni contiene 405 voti finali approvati che il parser ha potuto identificare. Per tutti i 359 voti finali Camera pubblicati coincidono identificativo, data e totali. Per A.C. 3106-A, l'indice abrevia il riferimento al numero base; la scheda della votazione 739/14 e il resoconto di seduta confermano il suffisso. Restano da attribuire ai singoli iter le altre 46 votazioni ufficiali individuate. [Archivio Camera](https://documenti.camera.it/apps/votazioni/Votazionitutte/risultatiFinStream.asp?CDDNATURA=FINALE&Legislatura=19) · [Seduta 739](https://www.camera.it/Leg19/410?idSeduta=0739&tipo=votazioni)

I resoconti della VII Commissione confermano tre nominali parziali del 23 maggio 2024. L'A.C. 1127 ha 15 favorevoli nominati e 7 astenuti aggregati. L'A.C. 1763 e l'A.C. 1764 hanno ciascuno 20 favorevoli nominati e 2 astenuti aggregati. L'interfaccia indica chiaramente la copertura parziale dei nominativi in italiano e inglese. Dal confronto interno con i totali risultano 585 eventi con conteggi nominali completi, 3 parziali e 53 senza nominativi. Il riscontro interno dei conteggi è distinto dalla verifica nominativa negli archivi ufficiali. [Resoconto della VII Commissione](https://www.camera.it/leg19/824?anno=2024&commissione=07&giorno=23&mese=05&pagina=data.20240523.com07.bollettino.sede00030.tit00020&tipo=C&view=)

La candidata aggiunge tre fiducie alla Camera sull'A.C. 2822-B (legge 180/2026). Il 6 ottobre l'articolo 1 ha 226 favorevoli, 147 contrari e 3 astenuti e l'articolo 2 ha 227 favorevoli, 149 contrari e 3 astenuti. Il 7 ottobre l'articolo 3 ha 228 favorevoli, 144 contrari e 3 astenuti. I nominativi provengono dagli appelli riportati nei resoconti e coincidono con i totali per opzione. I resoconti delle tre votazioni non attribuiscono gruppi ai nominativi. I gruppi alla data del voto restano da verificare. [Seduta 721](https://www.camera.it/leg19/410?idSeduta=721&tipo=stenografico) · [Seduta 722](https://www.camera.it/leg19/410?idSeduta=722&tipo=stenografico)

L'endpoint SPARQL del Senato ha restituito 331 associazioni tra atti e voti finali, per 261 votazioni elettroniche distinte della XIX legislatura nel perimetro della query. Le 212 righe elettroniche già presenti nel catalogo coincidono per numero dell'atto, data e totali e hanno un riferimento ufficiale individuale nel registro. La riga finale rimanente, A.S. 2098 del 25 novembre 2026, è un'approvazione per alzata di mano confermata dall'iter della seduta 480. I totali non sono riportati. Restano da attribuire ai singoli iter gli altri risultati dell'estrazione e da completare il censimento di fiducie, letture ed eventi di commissione. [Endpoint SPARQL](https://dati.senato.it/sito/23) · [A.S. 2098, trattazione in Assemblea](https://www.senato.it/node/94168/printable/print?did=60613&tab=trattazioni_aula) · [Digest e conteggi](comparison.json)

## Nominativi e gruppi dei finali elettronici Senato

Dei 212 finali elettronici a catalogo, 211 avevano già gli stessi nominativi e opzioni degli atti RDF del Senato. La candidata aggiunge i 186 nominativi dell'A.S. 1971, con 113 favorevoli, 71 contrari e 2 astenuti. Il confronto dei gruppi usa le affiliazioni e le denominazioni effettive alla data di ogni voto. La versione precedente aveva 210 ripartizioni o denominazioni diverse, una già coincidente e una mancante. Nella candidata i 212 finali elettronici coincidono per nominativi, opzione e ripartizione. Il Misto è trattato come gruppo parlamentare. [Prima](senate-nominal-before.json) · [Dopo](senate-nominal.json) · [Dettaglio](senate-nominal.csv) · [A.S. 1971, voto elettronico](https://dati.senato.it/votazione/19-454-2.html) · [Ontologia del Senato](https://dati.senato.it/sito/21)

```sh
python -m pipeline.audit_senate_nominal --download --cache .local/senate-nominal --output .local/senate-nominal-replay
```

## Replay

```powershell
New-Item -ItemType Directory -Force .local/parliamentary-audit
$query = (Get-Content -Raw docs/audit-parliamentary/senate-finals.rq) -replace '\s+', ' '
curl.exe --fail --get 'https://dati.senato.it/sparql' --data-urlencode 'format=application/sparql-results+json' --data-urlencode "query=$($query.Trim())" --output .local/parliamentary-audit/senate.json
python -m pipeline.audit_parliamentary_coverage --cache .local/camera-source --senate-file .local/parliamentary-audit/senate.json --output .local/parliamentary-audit
```

Gli hash dei cinque indici Camera e della risposta SPARQL indicano le catture di questa sessione. Gli archivi ufficiali sono aggiornati nel tempo. Lo script espone i disallineamenti nel report e non modifica il dataset dei voti.

## Finali dell'archivio oltre il confronto iniziale

Il [registro da riconciliare](finali-da-riconciliare.csv) espone 46 identificativi Camera e 49 Senato assenti dal confronto iniziale dei finali. Le associazioni multiple del Senato sono riunite sotto lo stesso ID di voto. L'elenco del Senato delle leggi approvate collega 36 eventi a un solo iter del catalogo. Per cinque di questi il catalogo registra già una lettura dello stesso atto e data, senza totali. Per due voti Camera l'elenco indica più leggi candidate a partire dallo stesso atto. Restano 57 eventi senza un iter identificato. Si è usato il titolo costituzionale per distinguere i due provvedimenti numerati 1/2026. La verifica puntuale dell'esito e della fase rimane necessaria per ogni nuovo evento. [Elenco ufficiale delle leggi](https://www.senato.it/leggi-e-documenti/statistiche/statistiche-sullattivita-legislativa/leggi-distinte-per-natura/dettaglio) · [Esempio del testo unificato A.S. 317](https://www.senato.it/leggi-e-documenti/disegni-di-legge/scheda-ddl?did=56050&tab=datiGenerali)

Le due fonti del confronto iniziale sono identificate in [comparison.json](comparison.json). Il SHA-256 della cattura HTML aggiuntiva dell'elenco del Senato è `433b5068f1caeba0588b1efaf7095549178e93ef9055bc0839355546c3858982`. Il confronto usa gli atti nell'iter dell'elenco ufficiale e conserva separatamente i candidati ricavati dal numero dell'atto nel catalogo.

## Verifica delle letture e delle fiducie

La candidata integra le cinque letture già censite e la fiducia A.S. 1509. I sei scrutini contengono 880 voti individuali. Per ogni nominativo sono stati verificati opzione e gruppo alla data. Gli ID sono 19-11-8, 19-35-17, 19-86-37, 19-86-8, 19-108-1 e 19-312-1. Gli eventi sono stati arricchiti nei rispettivi iter. Il catalogo resta di 641 eventi per 381 leggi. La copertura nominale è di 591 completi, 3 parziali e 47 assenti. [Registro](events.csv) · [Sintesi](comparison.json) · [Fiducia del 4 giugno 2025](https://www.senato.it/lavori/assemblea/comunicato-di-seduta?num=312)

L'errore dei gruppi nasceva dall'uso del codice del gruppo del mirror e della sua denominazione corrente come dato valido per ogni votazione del Senato. L'importazione ora usa il mirror per i nominativi e accetta le ripartizioni del Senato tramite riscontro nell'archivio ufficiale, con affiliazioni e denominazioni alla data. I test coprono una denominazione contemporanea spuria, la mancanza di conferma, il doppio identificativo e i nominativi delle cinque letture.

Il [registro delle assenze](nominali-assenti.csv) contiene i 47 eventi residui, con ragione e fonte verificata o tentata. Sette sono scrutini segreti o votazioni per alzata di mano. Per i restanti 40 il registro conserva le fonti puntuali e l'esito del tentativo. La distinzione fra lacuna di acquisizione e fonte originariamente priva di nominativi rimane in revisione quando il documento non lo dimostra.

Le risposte RDF dei sei voti hanno SHA-256 `1dfc676dc6e07ffc8c59792a9a87938a6ef2a0e5626e3014e54263219893cc31` per le cinque letture e `883f9b2318858d5a93bd6bd46c13d040696026984f4c0302c3e2174ac30b1b04` per la fiducia. Le affiliazioni e i nomi dei gruppi provengono dalle catture già documentate in [senate-nominal.json](senate-nominal.json).

## Riscontri Camera del 10 dicembre

I resoconti delle sedute 276 e 362 distinguono i due stralci. Il voto 276/7 del 9 aprile 2024 riguarda A.C. 1532-ter-A, legge 104/2024. Il voto 362/2 del 9 ottobre 2024 riguarda A.C. 1532-bis-A, legge 203/2024. Le associazioni sono state corrette nel registro e attendono l'integrazione nel catalogo.

Per tutti i 29 finali Camera dei 57 riferimenti con iter da verificare sono stati acquisiti i resoconti ai riferimenti esatti. Data, oggetto e conteggi coincidono con l'indice ufficiale. Cinque schede dell'atto confermano inoltre l'approvazione in quella lettura. Il [registro Camera](finali-riscontri-camera.csv) conserva oggetto integrale, riferimento, risultati e SHA-256 delle catture. L'approvazione in un ramo e la conclusione dell'iter legislativo hanno ciascuna la propria evidenza. [Seduta 276](https://documenti.camera.it/leg19/resoconti/assemblea/html/sed0276/stenografico.htm#votazione.007) · [Seduta 362](https://documenti.camera.it/leg19/resoconti/assemblea/html/sed0362/stenografico.htm#votazione.002)

Gli ulteriori esiti d'iter riguardano 11 riferimenti. Quattro appartengono al disegno costituzionale C. 1917 / S. 1353, respinto nel referendum confermativo del marzo 2026. Per sette l'iter ufficiale è stato identificato e la legge finale rimane da verificare. Restano 46 riferimenti con iter da identificare. Altri 33 hanno un iter già collegato a una legge del catalogo e attendono integrazione. Le cinque letture verificate completano il perimetro iniziale di 95. [Registro degli esiti](finali-esiti-iter.csv) · [Esito del referendum in Gazzetta Ufficiale](https://www.gazzettaufficiale.it/atto/vediMenuHTML?atto.codiceRedazionale=26A02490&atto.dataPubblicazioneGazzetta=2026-05-18&tipoSerie=serie_generale&tipoVigenza=originario)

## Integrazione delle votazioni già riconciliate

Le 33 votazioni abbinate agli iter entrano nelle schede delle leggi. Sono 17 della Camera e 16 del Senato. Ventinove chiudono una lettura che ha avuto seguito. Quattro chiudono l'iter della legge. Il registro conserva l'identificativo, l'oggetto ufficiale, gli atti abbinati, la fonte dell'iter e le impronte delle catture. Il voto su più atti abbinati compare una sola volta. [Registro di integrazione](finali-integrati.csv)

Per tutti i 33 eventi, i nominativi con l'opzione di voto riconciliano con i totali pubblicati. I gruppi della Camera provengono dal dettaglio dello scrutinio. Per il Senato le affiliazioni e le denominazioni sono verificate alla data del voto. Il catalogo conta 674 eventi per 381 leggi, con 624 eventi con nominativi completi, 3 parziali e 47 assenti. Nei 47 casi restano distinti 7 scrutini non nominali, 39 fonti puntuali non ancora acquisite e una fonte di commissione insufficiente. [Assenze](nominali-assenti.csv)

## Modalità dei voti del Senato

Le schede ufficiali di trattazione identificano 12 approvazioni per alzata di mano e 18 voti di fiducia con appello nominale tra gli eventi già pubblicati senza nominativi. Le 18 fiducie riportano i totali ufficiali. Per le alzate di mano è documentato l'esito, con l'unanimità quando il Senato la dichiara. Ogni caso compare una volta nel proprio iter. Il catalogo conserva 674 eventi. Dei 47 eventi privi di voti individuali, 19 sono non nominali, 18 sono fiducie per le quali restano da acquisire le liste individuali e 10 riguardano commissioni per le quali la documentazione acquisita è insufficiente a pubblicare i nominativi. [Registro](senato-modalita.csv)

## Nominativi delle 18 fiducie

I tabulati ufficiali delle votazioni qualificate, le risorse RDF e il resoconto stenografico restituiscono 2.974 scelte nominali su 18 fiducie già presenti. Quindici corrispondenze usano la risorsa RDF e il tabulato. Per le sedute 123 e 161, la stessa numerazione nel catalogo RDF rinvia a un altro voto. Fanno fede il tabulato per quella seduta, la sua colonna e l'anagrafe ufficiale dei senatori. Il resoconto della seduta 90 registra a mano tutte le opzioni per A.S. 803 dopo un guasto. Il registro conserva l'impronta di ogni fonte e delle affiliazioni usate, riferite alla data dello scrutinio. [Evidenze](senato-fiducie.csv) · [Seduta 90, verbale ufficiale](https://www.senato.it/service/PDF/PDFServer/BGT/1383574.pdf#page=40)

Il finale dell'A.S. 957 aggiunge un evento già riconciliato all'iter della legge 144/2025. I 130 voti e nove gruppi datati riconciliano con il tabulato della seduta 344. Il voto comprende gli atti assorbiti S. 956 e S. 1237. [Riscontro](finali-integrati.csv) · [Tabulato della seduta](https://www.senato.it/service/PDF/PDFServer/DF/444572.pdf#page=88)

Il catalogo raggiunge 675 eventi. La copertura pubblicata è di 643 scrutini con nominativi completi, 3 parziali e 29 atti senza nominativi. Delle 29 assenze, 19 derivano dalla modalità di voto e 10 riguardano fonti di commissione. La suite verifica la riconciliazione per opzione e gruppo di tutti i nuovi scrutini, l'unicità di ogni evento nell'iter e la protezione degli scrutini per alzata di mano e segreti.

## Riscontro legislativo e nominativi delle fiducie

I 46 riferimenti della coda senza iter sono stati attribuiti con le schede ufficiali dei due rami. Il controllo dei sette iter già identificati riscontra S. 2065-B approvato definitivamente il 10 dicembre, con verifica della pubblicazione in Gazzetta ancora aperta. Dei 95 riferimenti complessivi, 49 hanno un iter ufficiale e la legge finale resta da accertare. Due voti appartengono alla legge 228/2026, successiva al termine del catalogo del 26 novembre. Il finale S. 957 della legge 144/2025 è stato riconciliato con 130 voti e nove gruppi datati. [Esiti legislativi](finali-esiti-iter.csv) · [Legge 228/2026](https://www.gazzettaufficiale.it/eli/id/2026/12/09/26G00246/sg) · [Legge 144/2025](https://www.gazzettaufficiale.it/eli/id/2025/10/03/25G00152/sg)

La pubblicazione #44 include anche 2.974 scelte individuali per 18 fiducie, con ripartizione datata. Il resoconto della seduta 90 supplisce al guasto del sistema elettronico. Nelle sedute 123 e 161, per le quali il numero dello scrutinio nel catalogo RDF corrisponde a un altro voto, i nominativi e le opzioni sono stati acquisiti dal tabulato ufficiale. Restano 29 eventi senza nominativi, 19 per modalità e 10 per documentazione di commissione. [Registro delle fiducie](senato-fiducie.csv) · [Assenze](nominali-assenti.csv) · [Verbale seduta 90](https://www.senato.it/service/PDF/PDFServer/BGT/1383574.pdf#page=40)

I dieci verbali di commissione documentano otto esiti unanimi al Senato, un'approvazione del testo emendato e un voto nominale finale unanime alla Camera per A.C. 1886. Le fonti consultate non espongono i tabulati individuali. Il registro conserva l'esito, la pagina o il verbale e l'impronta. L'unanimità da sola non identifica i votanti. [Registro delle assenze](nominali-assenti.csv) · [Bollettino della XII Commissione](https://documenti.camera.it/leg19/resoconti/commissioni/bollettini/html/2026/10/01/12/comunic.htm)

## Riscontro del registro all’11 dicembre 2026

Consultate le 47 schede ufficiali di iter che coprono i 49 riferimenti con legge finale ancora da accertare. Le nuove catture conservano il passaggio e lo SHA-256 per ciascun riferimento. L’ultima fase esposta per questi atti non costituisce un’approvazione definitiva. Le schede di S. 985 e S. 2003 specificano gli atti assorbiti. C. 2984 risulta all’esame dell’Assemblea. [Esiti legislativi](finali-esiti-iter.csv) · [Scheda C. 2984](https://www.camera.it/leg19/126?leg=19&idDocumento=2984)

Il perimetro del catalogo resta il 26 novembre, con 675 eventi su 381 leggi. La legge 228/2026 è del 27 novembre e il suo iter si conclude il 4 novembre. La Gazzetta del 9 dicembre e i relativi lavori preparatori riconciliano i due scrutini C. 2670 e S. 2015 con la legge promulgata oltre il termine editoriale. L’indice dell’Osservatorio della Camera acquisito l’11 dicembre si ferma ancora a 381 leggi e non include la 228/2026. Il Senato ha approvato definitivamente S. 2065-B il 10 dicembre. Il controllo della Serie generale fino al n. 288 dell’11 dicembre lascia aperta la pubblicazione della conversione. [Lavori preparatori della legge 228](https://www.gazzettaufficiale.it/do/atto/vediLavoriPreparatori?atto.codiceRedazionale=26G00246&atto.dataPubblicazioneGazzetta=2026-12-09) · [Seduta 483 del Senato](https://www.senato.it/lavori/assemblea/comunicato-di-seduta?num=483) · [Serie generale n. 288](https://www.gazzettaufficiale.it/gazzetta/serie_generale/caricaDettaglio?dataPubblicazioneGazzetta=2026-12-11&numeroGazzetta=288)

Restano tre scrutini nominali parziali. I resoconti del 23 maggio 2024 attestano tutti i nomi dei favorevoli. Per gli astenuti riportano il totale e, per il C. 1127, le dichiarazioni dei gruppi PD e Italia Viva. Le dichiarazioni descrivono l’intenzione dei gruppi. Le opzioni individuali degli astenuti restano da documentare.

| Atto                                                                                                                                                                                                                                                         | Favorevoli nominativi | Astenuti complessivi | SHA-256 del resoconto                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------: | -------------------: | ------------------------------------------------------------------ |
| [A.C. 1127, p. 3](https://documenti.camera.it/apps/commonServices/getDocumento.ashx?idLegislatura=19&sezione=commissioni&tipoDoc=stenografico_pdf&tipologia=leg&anno=2024&mese=05&giorno=23&view=filtered&idCommissione=07&numero=0002&tipoSeduta=A1#page=3) |                    15 |                    7 | `edd05b88e65e8569487a1623b58bc4bc6cddb514deb1e7bc5d89e2eeb60896dc` |
| [A.C. 1763, p. 4](https://documenti.camera.it/apps/commonServices/getDocumento.ashx?idLegislatura=19&sezione=commissioni&tipoDoc=stenografico_pdf&tipologia=leg&anno=2024&mese=05&giorno=23&view=filtered&idCommissione=07&numero=0003&tipoSeduta=A2#page=4) |                    20 |                    2 | `674d8960e2c838ac62ce559c13b7be96f6bd9a615b0e4327f5a1c40f5a268c73` |
| [A.C. 1764, p. 3](https://documenti.camera.it/apps/commonServices/getDocumento.ashx?idLegislatura=19&sezione=commissioni&tipoDoc=stenografico_pdf&tipologia=leg&anno=2024&mese=05&giorno=23&view=filtered&idCommissione=07&numero=0004&tipoSeduta=A3#page=3) |                    20 |                    2 | `4000cf8dba6d888a2291419f9bd244b03ea5d559b6213bc8946c2830c51932af` |

Per le dieci sedute prive di ripartizione è stato ricontrollato il materiale ufficiale acquisito. L’indice cronologico dei resoconti in sede legislativa della Camera non espone il fascicolo del 1º ottobre per il C. 1886. Il bollettino attesta il voto unanime e rinvia al resoconto in fascicolo separato. Gli otto test della pipeline parlamentare sono passati, compresi quelli sulle attribuzioni storiche dei gruppi e sulla conservazione degli scrutini senza nominativi. [Bollettino del 1º ottobre, pagina 129](https://documenti.camera.it/leg19/resoconti/commissioni/bollettini/pdf/2026/10/01/leg.19.bol0741.data20261001.com12.pdf#page=2) · [Registro degli eventi](events.csv)
