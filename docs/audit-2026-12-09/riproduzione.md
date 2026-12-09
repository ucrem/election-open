# Riproduzione delle verifiche

I download di riferimento sono stati acquisiti il 9 dicembre 2026 a partire dalle 21:38 CET. La copia integrale delle risposte pubbliche è conservata localmente in `.local/audit-2026-12-09/public/`. `.local/audit-2026-12-09/it__polls` contiene la risposta HTML italiana e `.local/audit-2026-12-09/http.json` contiene percorso, orari HTTP, stato, digest, dimensioni e cache osservati. Le copie di lavoro dei testi PCM e i loro metadati si trovano nella sottocartella `pcm/`. I PDF originali non fanno parte del report.

Da `E:\election-open`, con Python 3.11 o successivo e senza dipendenze esterne per questo script:

```powershell
python docs/audit-2026-12-09/reproduce.py .local/audit-2026-12-09/public --polls-html .local/audit-2026-12-09/it__polls > .local/audit-2026-12-09/numeric.json
```

Il replay delle date usa solo le rettifiche candidate documentate nella matrice. La parità col sito usa le quote non arrotondate del payload HTML e visita ciascuna data e opzione. I dati dei benchmark sono trascrizioni puntuali definite nel [file con i comparatori](benchmarks.json). Gli alias temporali e il riferimento all’orientamento riprendono le regole del commit auditato. Per leggere una fotografia nuova, salvare gli URL sotto i loro nomi standard in una directory separata e passarla allo script. Le elaborazioni avranno allora le date e la copertura della nuova fotografia. [Dati correnti](https://www.electionopen.com/data/v1/it/national-polls.json) · [Storico](https://www.electionopen.com/data/v1/it/national-polls-history.json)

| File in produzione                | SHA-256                                                            |
| --------------------------------- | ------------------------------------------------------------------ |
| national-polls.json               | `09a6e35290a8127ad0afd62eae7b786330150b632db8f4aea7fa8713f31935c7` |
| national-polls-history.json       | `1c6da6be5ae51b522c90aaa8c1d677f7e2acea3447df894026a6be35d84e09d8` |
| municipal-projection-summary.json | `a10c6872183c10d4d88177351e8096d46f0727f9b1eae494b0e7b47b79986c4c` |
| municipal-projection.json         | `5e84374e7195f2b8a5d388f9bae69797b1ec6c718b626c613f66b5cddac765c4` |
| municipal-projection.json.gz      | `4016726b69c51647d266e3500b062919d4b1020ba36019125c5123814ad3b90c` |
| territorial-polls.json            | `3dbd5948ba480f62516554a46478ae462fa0d43c3139a6b275191764b4c941d6` |
| camera-2022-territorial.json      | `d253653d2de5c282646cedbe3e9a0652fae3cc6e9d127a3a3b05e29c6eeedc9f` |
| boundaries-2026.json              | `6942c721c0b6b364cf3ea1081fa7877e8291a976df2dc5b1893f19e37ce7d38a` |
| party-details.json                | `fd15d585eae713aeccc38a734a230e2ff1f5d4eca3b987125460c4e20f761688` |
| party-register.json               | `bddf1e91ddd6a1ce05df0546bac2304b7cada0daf7f45fa370e986e438ec451c` |
| party-activity.json               | `b00e6db55c28cb8a25ab52384d4d82939830b52fb8151ac36eefe670968dc052` |
| programs.json                     | `131d283dafb08ab1b9b5180b866fef7e41ed0a2ba3e2f8830a96092b30de4498` |
| program-parliamentary-votes.json  | `37bd62202cba6852bad47ed2b084fd4bac2a83a66b12c3f7826aada15200c1e9` |
| national-demo.json                | `391148375d1a44d7090b31027a205a2b450f6c5ffa8cbb15a95c0287145da475` |

Per ripetere un confronto puntuale PCM, usare il filtro su autore e periodo di realizzazione, individuare data d’inserimento e committente, aprire la scheda nella stessa sessione, e verificare l’identificativo nell’intestazione del download del rapporto. Leggere il quesito con le relative risposte e la nota sul campione. Il CSV riporta le date originali confrontate e il carattere preliminare dei match testuali per quantità ed etichetta. [Archivio PCM](https://www.sondaggipoliticoelettorali.it/ListaSondaggi.aspx?st=SONDAGGI)

Verifica del modello territoriale di progetto, in modalità di confronto e con dipendenze della repository installate:

```powershell
python -m pipeline.build_municipal_projection --download --check
```

La pipeline controlla gli hash degli input Eligendo e Istat e confronta gli artefatti. La replica indipendente ricalcola anche i target, i seggi illustrativi, l’identità del JSON semplice e decompresso e la concentrazione dei pesi.
