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

F combina 75% swing e 25% quota nazionale e riequilibra. G limita gli scarti locali al 95º percentile storico per lista, poi applica un fattore di affidabilità pari ai voti validi di origine divisi per i voti validi più 500 e riequilibra. I parametri sono impostati per confronti esplorativi, senza usare i risultati di destinazione per stimarli. Gli CSV riportano risultati per lista e regione e per fasce di voti validi di origine (sotto 500, 500–1.999, 2.000–9.999, almeno 10.000) e per rapporto osservato fra voti validi di destinazione e origine (sotto 0,80, 0,80–0,949, 0,95–1,049, almeno 1,05). Il rapporto è un indicatore di variazione dei voti validi e comprende anche cambiamenti della popolazione. La dimensione demografica e l'affluenza sul corpo elettorale richiedono denominatori distinti.

## Esito e riproduzione

L’esercizio sulle europee usa gli stessi parametri delle politiche. Con il target preelettorale, F ha la MAE comunale minore, 3,12 punti, e individua la prima lista nel 75,09% dei comuni eleggibili. L’IPF attuale ottiene 6,52 punti e il 44,87%. Il modello E ha la MAE ponderata per voti più bassa, 2,61 punti. Il risultato preelettorale si basa su una singola onda europea. Prima di scegliere un nuovo modello servono ulteriori prove temporali e un test specifico per il profilo di Futuro Nazionale. Restano aperte la copertura delle fonti storiche e la calibrazione di intervalli di incertezza.

```sh
python -m pipeline.research_territorial --inputs .local/backtest --output .local/research-replay --download
```

[Configurazione](research-config.json) · [Metriche dei modelli](research-models.csv) · [Metriche per lista](research-lists.csv) · [Fasce e regioni](research-subgroups.csv) · [Target nazionali](research-national.csv)
