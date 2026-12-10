# Prova di sospensione su Vercel Preview · 10 dicembre 2026

Il [deployment di test](https://vercel.com/election-open/election-open/6ESWGCUkPi5eZaCa6PYJToCpQVtd) usa il commit vuoto `80bfbaf` sul ramo `work/data-integrity-validation`. La finestra temporanea è stata impostata esclusivamente per quel ramo Preview, dalle 14:55:16 alle 14:57:46 CET. La variabile è stata rimossa dopo la prova. Il dominio di produzione ha continuato a servire Sondaggi durante la finestra.

Sono state osservate 50 navigazioni durante la finestra, comprese due richieste allo stesso URL e una variante con query per il controllo della cache. Tutte mostravano l'avviso. Il campione comprendeva la Home, tutte le pagine del sitemap e le viste ultima rilevazione e qualità IT/EN. Sono stati verificati i 18 asset del manifest, il dataset demo, il manifest, gli alias correnti/storico/programmi, il namespace con ID e un ID malformato. Il percorso RSC e il valore dell'header no-store sono stati verificati dalla prova runtime locale della candidata. [Log Vercel](https://vercel.com/election-open/election-open/logs?deploymentIds=dpl_6ESWGCUkPi5eZaCa6PYJToCpQVtd)

| Ora CET                 | Richiesta o osservazione                                   | Esito           |
| ----------------------- | ---------------------------------------------------------- | --------------- |
| 14:54:31.87             | IT Sondaggi, URL poi ripetuto in pausa                     | Pagina visibile |
| 14:54:55.71             | Manifest V1                                                | 200 nei log CDN |
| 14:55:19.53             | IT Sondaggi, stesso URL                                    | 503             |
| 14:55:20.72             | IT Qualità                                                 | 503, middleware |
| 14:55:21.40             | EN Qualità                                                 | 503             |
| 14:55:21.93             | Manifest V1                                                | 503             |
| 14:55:22.49–14:55:24.31 | JSON sondaggi correnti e storici, alias correnti e storico | 503             |
| 14:55:25.58–14:55:26.17 | Manifest diretto e JSON con ID di pubblicazione            | 503             |
| 14:55:28.68             | Sitemap                                                    | 503             |
| 14:55:54.39             | IT Sondaggi con query nuova                                | Avviso visibile |
| 14:55:57.76             | IT Sondaggi sul dominio di produzione                      | Pagina visibile |
| 14:56:33.92             | IT Sondaggi, nuova ripetizione                             | Avviso visibile |
| 14:57:47.04             | IT Sondaggi dopo la chiusura                               | 200 nei log CDN |
| 14:57:50.25             | IT Qualità dopo la chiusura                                | 200 nei log CDN |
| 14:57:52.33             | Manifest V1 dopo la chiusura                               | 200 nei log CDN |

Gli host immutabili storici campionati hanno richiesto l'autenticazione durante il controllo ordinario, e l'alias pubblico Vercel reindirizza al dominio canonico. La prova ospitata riguarda l'applicazione, la CDN Vercel e quel deployment. Gli intermediari esterni e il comportamento durante una consultazione effettiva restano in revisione.
