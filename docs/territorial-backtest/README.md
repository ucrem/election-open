# Backtest delle proiezioni territoriali

## Politiche 2018 → 2022

Valutazione sui voti comunali di lista della Camera. Le previsioni usano i totali dei voti di lista 2018 come pesi territoriali. La MAE misura l'errore assoluto medio in punti percentuali. Per il primato si contano 7.563 comuni in cui tutte le liste effettivamente prime sono riconosciute dal crosswalk. Il tasso è calcolato confrontando gli insiemi delle liste prime, anche a pari merito. [Protocollo congelato](protocol.md) · [Dati Eligendo](https://elezionistorico.interno.gov.it/eligendo/opendata.php)

| Modello                           | MAE comunale | RMSE comunale | MAE ponderata | MAE provinciale | MAE regionale | MAE liste nuove | Lista prima |
| --------------------------------- | -----------: | ------------: | ------------: | --------------: | ------------: | --------------: | ----------: |
| A · Profilo 2018                  |         6,46 |         10,38 |          6,20 |            6,09 |          5,90 |            2,32 |      18,04% |
| B · Swing uniforme, sondaggi      |         3,09 |          5,11 |          2,59 |            2,16 |          1,93 |            1,16 |      49,01% |
| C · IPF, sondaggi                 |         5,87 |          8,92 |          3,42 |            2,46 |          2,21 |            5,75 |      28,03% |
| D · IPF, risultato nazionale noto |         5,96 |          9,67 |          3,11 |            2,08 |          1,72 |            6,10 |      32,28% |

B e C usano le stesse quote nazionali, ottenute da due rilevazioni chiuse e pubblicate entro il 9 settembre e ponderate per i campioni dichiarati di 1.200 e 4.600 interviste. Questo confronto misura la sensibilità alla distribuzione territoriale con quei target. La selezione delle onde si limita alle fonti primarie comparabili acquisite per questa prova. [SWG, pagina 3](https://www.swg.it/pa/attachment/631b87ba5d877/Radar_speciale%20Elezioni%20verso%20il%20voto%2C%209%20settembre%202022.pdf#page=3) · [Termometro Politico](https://www.termometropolitico.it/1602190_sondaggi-tp-fdi-stacca-il-pd-il-m5s-aggancia-la-lega.html)

L'IPF con sondaggi migliora rispetto al profilo 2018, ma lo swing uniforme produce errori minori a tutti i livelli geografici e identifica più spesso la lista in testa. Il 95º percentile degli errori assoluti passa da 11,62 punti con B a 20,05 con C. Per Azione–Italia Viva la MAE comunale passa da 2,38 a 12,38 punti. Una lista nuova senza voti storici parte, in C e D, dalla stessa quota di un singolo pseudovoto attribuita in ogni comune. Il fit mantiene il totale comunale e amplia l'effetto di questo seme nei comuni più piccoli. La differenza tra MAE comunale e ponderata è coerente con questa sensibilità, senza isolare tutte le cause di errore.

D usa i risultati nazionali effettivi della Camera 2022. È una prova diagnostica a posteriori che isola il fit della distribuzione territoriale con target noti. Mantiene i pesi comunali 2018 e migliora la MAE regionale rispetto a B. La MAE comunale e quella delle nuove liste restano più alte. La prova impiega la funzione IPF e il seme della proiezione riproducibile, con un crosswalk specifico per il 2022. Il profilo donatore speciale utilizzato oggi per Futuro Nazionale resta fuori da questo esperimento.

Copertura effettiva di 7.771 comuni su 7.830 nel file Camera 2022 per il perimetro di voto di lista, pari al 99,25% dei comuni e al 99,19% dei relativi voti di lista. Le 59 esclusioni del target comprendono 14 cambi territoriali rilevati e 45 nomi senza corrispondenza univoca. Si sommano le porzioni comunali di collegi diversi. Il denominatore del target è la somma del campo dei voti di lista del file comunale, al netto dell'estero e fuori dalla Valle d'Aosta. I voti espressi soltanto per il candidato e i totali nazionali della proclamazione appartengono a un altro perimetro. [Risultati Camera 2022](https://www.dati.gov.it/node/view-dataset/dataset?id=caca3eec-122a-4668-a75b-3a2426ce3ae6) · [Esclusioni](camera-exclusions.csv)

## Europee 2019 → 2024

Il test europeo ha un proprio crosswalk e mette a confronto due elezioni del Parlamento europeo. D usa il risultato nazionale 2024 come target noto ex post. La MAE dei nuovi simboli aumenta da 2,61 a 6,26 punti nonostante la riduzione dell'errore medio ponderato. La copertura è di 7.869 comuni su 7.896, pari al 99,66% dei comuni e al 99,60% dei voti di lista nel file. Il test esclude le tabelle separate dell'estero e dei fuori sede. [Dati europee 2024](https://data.europa.eu/data/datasets/m_it-elezioni-europee-2024?locale=it) · [Esclusioni](europe-exclusions.csv)

| Modello                           | MAE comunale | RMSE comunale | MAE ponderata | MAE provinciale | MAE regionale | MAE liste nuove | Lista prima |
| --------------------------------- | -----------: | ------------: | ------------: | --------------: | ------------: | --------------: | ----------: |
| A · Profilo 2019                  |         7,62 |         12,64 |          7,38 |            7,24 |          7,23 |            2,61 |      11,02% |
| D · IPF, risultato nazionale noto |         6,52 |         10,07 |          3,52 |            2,40 |          2,02 |            6,26 |      38,78% |

## Riproduzione

```sh
python -m pip install -r requirements.txt
python -m pipeline.backtest_territorial --download --inputs .local/territorial-inputs --output .local/territorial-results
```

[Configurazione, URL delle fonti e SHA-256](config.json) · [Script](../../pipeline/backtest_territorial.py) · [Risultati JSON](results.json) · [Metriche dei modelli](model-metrics.csv) · [Metriche per lista](list-metrics.csv) · [Crosswalk comunale Camera](camera-crosswalk.csv) · [Crosswalk comunale Europee](europe-crosswalk.csv)

Per i due sondaggi storici il programma usa i valori trascritti nella configurazione, con il campione e la data di ciascuna fonte. Gli archivi originali di voto e della geografia si scaricano dagli URL con checksum verificato. Il protocollo è stato fissato nel commit `a57e16f`. Il parser traduce in una sola regione le grafie di Trentino-Alto Adige nei due archivi, compresa la variante del 2018 che perde la vocale accentata. La prova interessa il ramo di ricerca. La pubblicazione e il modello di produzione non sono stati modificati.
