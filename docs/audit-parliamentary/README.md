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
