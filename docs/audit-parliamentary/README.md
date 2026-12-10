# Riscontro degli iter parlamentari · 10 dicembre 2026

La baseline della XIX legislatura nel perimetro del Governo comprende 381 leggi e 638 eventi. La candidata comprende 641 eventi. Per 256 leggi il dataset registra eventi in entrambi i rami. I voti finali sono presenti in entrambi i rami per 202 leggi, solo alla Camera per 156, solo al Senato per 11. Le 12 rimanenti hanno almeno un altro evento documentato. Questi sono conteggi del dataset, da confrontare con gli iter ufficiali. [Copertura per legge](coverage-by-law.csv) · [Registro degli eventi](events.csv)

| Ramo   | Voti finali | Letture | Commissione | Fiducia | Alzata di mano | Totale |
| ------ | ----------: | ------: | ----------: | ------: | -------------: | -----: |
| Camera |         359 |       0 |          17 |       3 |              0 |    379 |
| Senato |         213 |      35 |           9 |       1 |              4 |    262 |

## Verifiche svolte

L'indice elettronico della Camera acquisito per i cinque anni contiene 405 voti finali approvati che il parser ha potuto identificare. Per tutti i 359 voti finali Camera pubblicati coincidono identificativo, data e totali. Per A.C. 3106-A, l'indice abrevia il riferimento al numero base; la scheda della votazione 739/14 e il resoconto di seduta confermano il suffisso. Restano da attribuire ai singoli iter le altre 46 votazioni ufficiali individuate. [Archivio Camera](https://documenti.camera.it/apps/votazioni/Votazionitutte/risultatiFinStream.asp?CDDNATURA=FINALE&Legislatura=19) · [Seduta 739](https://www.camera.it/Leg19/410?idSeduta=0739&tipo=votazioni)

I resoconti della VII Commissione confermano tre nominali parziali del 23 maggio 2024. L'A.C. 1127 ha 15 favorevoli nominati e 7 astenuti aggregati. L'A.C. 1763 e l'A.C. 1764 hanno ciascuno 20 favorevoli nominati e 2 astenuti aggregati. La candidata indica chiaramente la copertura parziale dei nominativi nell'interfaccia italiana e inglese. Dal confronto interno con i totali risultano 584 eventi con conteggi nominali completi, 3 parziali e 54 senza nominativi. Il riscontro interno dei conteggi è distinto dalla verifica nominativa negli archivi ufficiali. [Resoconto della VII Commissione](https://www.camera.it/leg19/824?anno=2024&commissione=07&giorno=23&mese=05&pagina=data.20240523.com07.bollettino.sede00030.tit00020&tipo=C&view=)

La candidata aggiunge tre fiducie alla Camera sull'A.C. 2822-B (legge 180/2026). Il 6 ottobre l'articolo 1 ha 226 favorevoli, 147 contrari e 3 astenuti e l'articolo 2 ha 227 favorevoli, 149 contrari e 3 astenuti. Il 7 ottobre l'articolo 3 ha 228 favorevoli, 144 contrari e 3 astenuti. I nominativi provengono dagli appelli riportati nei resoconti e coincidono con i totali per opzione. I resoconti delle tre votazioni non attribuiscono gruppi ai nominativi. I gruppi alla data del voto restano da verificare. [Seduta 721](https://www.camera.it/leg19/410?idSeduta=721&tipo=stenografico) · [Seduta 722](https://www.camera.it/leg19/410?idSeduta=722&tipo=stenografico)

La ricerca massiva del Senato ha incontrato HTTP 403 nell'endpoint di consultazione, pagine senza un corpo utile o HTTP 202 sugli export tentati. Rimangono da esaminare nominali, gruppi alle date di voto, fiducie e letture del Senato. I voti segreti nelle letture Camera della legge 180/2026 e la fiducia del Senato per la legge 80/2025 restano rappresentati come atti distinti. I voti consultivi, gli emendamenti e gli ordini del giorno non costituiscono un censimento del progetto. [Download ufficiali Senato](https://dati.senato.it/sito/scarica_i_dati) · [Dati e digest del riscontro Camera](comparison.json)

## Replay

```sh
python -m pipeline.audit_parliamentary_coverage --cache .local/camera-source --output .local/parliamentary-audit
```

Gli hash dei cinque indici indicano la cattura di questa sessione. L'archivio ufficiale è aggiornato nel tempo. Lo script espone i disallineamenti nel report e non modifica il dataset dei voti.
