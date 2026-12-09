# ElectionOpen Italia · Verifica prima/dopo

**9 dicembre 2026.** Il confronto usa la risposta di produzione congelata nel primo audit, con cutoff nazionale **8 dicembre** e territoriale **2 dicembre**. Il dopo è una ricostruzione delle correzioni sulle stesse entrate. I build statici e runtime sono stati verificati separatamente. Le pull request sono ordinate per dipendenza e l’ambiente di produzione resta al di fuori della convalida.

## Correzioni e risultati

| Verifica               | Prima                                                                                             | Dopo                                                                                                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fine campo PCM         | 45 valori discordanti                                                                             | 45 rettifiche con pin di fonte e traccia del valore precedente. Nessuna discordanza residua per le stesse righe.                                                                                  |
| Storico                | 49 valori diversi dal replay corretto, su cinque date                                             | M5S 9 febbraio 11,700 → 12,543%; FdI 18 maggio 28,500 → 27,733%. Scarto massimo 0,843 pp. Il replay corretto lascia zero differenze ulteriori contro le stesse note.                              |
| Media nazionale a 8/12 | 6 istituti; FdI 27,635%, PD 20,086%, M5S 12,763%, FI 7,168%, AVS 5,972%, Lega 5,681%              | Stessi dati e risultati, comprese le prove su pesi alternativi. Venti giorni precedenti più il giorno di riferimento, ultimo campo eleggibile per istituto, pesi per campione totale.             |
| Voto nazionale         | Nessun ID ripetuto, onda identica o intervallo invalido nel replay                                | 75 onde dopo unione di corrente e storico. Le cinque onde nazionali senza ID PCM e la Sicilia senza ID vengono trattate separatamente. La copertura esterna completa resta da provare.            |
| Proiezione             | Cutoff 2/12, 14464/14477/14480/14482, input 2022, 7.822 su 7.896 comuni                           | Target ricostruiti entro 0,000049 pp e gzip equivalente al JSON. Le medie nazionali e le mappe hanno dipendenze e cutoff espliciti.                                                               |
| Voto locale            | 5 regioni su 20, scenari diversi                                                                  | Il prodotto espone il range del campo nella legenda e continua a mostrare scenario e data per regione. Sicilia resta una rilevazione di scenario con lista centrista congiunta.                   |
| Simulatore             | 400/200 seggi, di cui 26/13 per il gruppo residuale, 24/12 per il centro composito                | Stesso motore proporzionale illustrativo. Identificatore di modello e dipendenza nel manifest; premio illustrativo a pari input, dati reali richiesti separatamente per ramo.                     |
| Orientamento           | Sinistra/centrosinistra 40,3%; centro 3,8%; destra/centrodestra 47,4%; non classificato 8,5%      | 26,2%, 3,8%, 47,4%, 22,6%. Tre assegnazioni di profilo prive di evidenza ideologica contemporanea rimosse; due di queste concorrevano al grafico. Le quote delle singole liste restano identiche. |
| Leggi e votazioni      | 381 leggi e 635 eventi, 585 con totali                                                            | 381 leggi e 638 eventi, 588 con totali; 584 aggregazioni nominali già disponibili. Nessuna incongruenza nei conteggi nominali o negli indici delle persone nel replay.                            |
| Programmi              | 406 schede nell’istantanea, 235 senza una data a livello scheda                                   | Copertura storica invariata. Il caso del decreto sicurezza collega entrata in vigore e fonti legislative e distingue l’esito dell’obiettivo, da verificare.                                       |
| Pausa                  | L’alias programmi e il percorso diretto rispondevano ancora nel runtime con il matcher precedente | Percorsi IT/EN, V1, diretti, alias, URL versionati e RSC provati prima, durante e dopo la pausa fittizia. In pausa, runtime 503 con `private, no-store`; export statico con soli avvisi.          |

Per la legge 180/2026 la serie pubblica conserva prima Camera (217/152/2), Senato (113/71/2) e ultima Camera (227/164/0). I due scrutini segreti Camera espongono totali. Per la legge 80/2025 ha anche la fiducia Senato (109/69/1). Il confronto sulla normativa usa il testo vigente dal 24 ottobre e il testo corredato di note. [Camera, prima lettura](https://documenti.camera.it/apps/votazioni/votazionitutte/schedavotazione.asp?Legislatura=19&RifVotazione=691_1&tipo=dettaglio) · [Senato, S. 1971](https://www.senato.it/leggi-e-documenti/disegni-di-legge/scheda-ddl?did=60317&tab=votazioni) · [Camera, terza lettura](https://documenti.camera.it/apps/votazioni/votazionitutte/schedavotazione.asp?Legislatura=19&RifVotazione=723_1&tipo=dettaglio) · [Senato, S. 1509](https://www.senato.it/service/PDF/PDFServer/DF/443224.pdf#page=77) · [Gazzetta Ufficiale](https://www.gazzettaufficiale.it/eli/id/2026/10/09/26G00201/sg) · [Normattiva, testo corredato di note](https://www.normattiva.it/eli/id/2026/10/23/26A05611/CONSOLIDATED/) · [G.U., legge 80/2025](https://www.gazzettaufficiale.it/eli/id/2025/06/09/25G00088/sg)

La collaborazione documentata al tavolo del centrosinistra del 7 novembre e l’intesa dichiarata da Alternativa Popolare il 30 ottobre figurano come fatti datati. I riferimenti ai gruppi parlamentari sono osservazioni alla data di verifica. L’appartenenza alla maggioranza resta da verificare per queste tre schede. [Tavolo programmatico](https://www.piueuropa.eu/centrosinistra_avviato_il_tavolo_per_il_programma_comune_obiettivo_concludere_entro_novembre) · [Alternativa Popolare](https://www.alternativapopolare.it/alternativa-popolare-centrodestra-avanti-insieme/) · [Camera, composizione gruppi](https://www.camera.it/Leg19/46)

### Ripetibilità statistica

| Peso                     | MAE rispetto alla rilevazione successiva, prima → dopo (pp) | MAE escludendo l’istituto della rilevazione successiva, prima → dopo (pp) |
| ------------------------ | ----------------------------------------------------------: | ------------------------------------------------------------------------: |
| Campione totale          |                                             0,3813 → 0,3770 |                                                           0,4755 → 0,4714 |
| Uniforme                 |                                             0,3943 → 0,3907 |                                                           0,4676 → 0,4642 |
| Radice del campione      |                                             0,3876 → 0,3837 |                                                           0,4716 → 0,4678 |
| Emivita 7 gg             |                                             0,3962 → 0,3804 |                                                           0,4556 → 0,4567 |
| Campione ed emivita 7 gg |                                             0,3849 → 0,3710 |                                                           0,4619 → 0,4628 |
| Tetto 35%                |                                             0,3960 → 0,3917 |                                                           0,4676 → 0,4635 |

Le medie del confronto congelato restano distanti 0,280 pp da YouTrend/AGI, 0,184 da BiDiMedia, 0,124 da PolitPro, 0,162 da Pollytico e 0,162 da Sondagio (MAE sulle opzioni comuni; edizioni e copertura documentate in [benchmarks.json](benchmarks.json)). Il test riguarda altre rilevazioni demoscopiche. Per una misura di accuratezza elettorale servono più tornate comparabili e previsioni con timestamp osservato. I campioni effettivi e i house effects richiedono dati ulteriori; i pesi adottati rimangono invariati.

## Esito dei rilievi

| Rilievo | Esito e criterio residuo                                                                                                                                                                                                                                                                                                          |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1-01   | Correzione riprodotta, protezione del seed precedente e registro additivo.                                                                                                                                                                                                                                                        |
| P1-02   | Riscontro: 14314 e 14346 sono quesiti di lista senza condizione di coalizione. 14379 esplicita la condizione. Metadati distinti, nessuna riclassificazione basata sull’ipotesi iniziale errata.                                                                                                                                   |
| P1-03   | Vincoli e metadati per le 75 rilevazioni della fotografia. Basi di domanda, allocazioni e campioni effettivi mancanti restano nulli in attesa di fonte.                                                                                                                                                                           |
| P1-04   | Manifest, validazione, CAS, payload immutabili e rollback. Puntatori separati per bundle statico, con preflight che richiede una versione preparata per il nuovo deployment. Gli export dinamici storici verificano gli hash salvati. La transizione completa su Supabase/Vercel con dataset rappresentativi resta da collaudare. |
| P1-05   | Alias territoriale datato «Il Centro di Calenda» con fonte. L’assegnazione corregge circa 0,305 pp nel controfattuale che include EMG. In revisione le eventuali liste o alleanze che richiedono identificazione autonoma.                                                                                                        |
| P1-06   | Corrette le tre attribuzioni riscontrate, assi e date distinti, sconosciuti espliciti. La verifica su tutte le fonti di orientamento prosegue per copertura.                                                                                                                                                                      |
| P1-07   | Riconciliate le leggi 180/2026 e 80/2025 con gli atti primari. Identificazione per lettura, seduta, ramo e data e gate anti-attribuzione dello scrutinio segreto per le conferme. Fonti e letture non coperte per le altre leggi richiedono revisione.                                                                            |
| P1-08   | Identità e dipendenze del simulatore semplificato esplicite; verifica del perimetro normativo. Motore conforme e dati separati per Camera e Senato in roadmap.                                                                                                                                                                    |
| P1-09   | In revisione. Riprova PCM per Only Numbers, campo 2–3/12, senza righe restituite. Individuata la pagina del 4/12 del diffusore e due cronache con le stesse percentuali di coalizione. La nota ufficiale, il quesito di lista, il campione e la comparabilità richiedono conferma. Nessuna entrata nella coorte.                  |
| P2-01   | SHA dei PDF, digest semantico dei campi confrontati in caso di divergenza e contestualizzazione dei casi. Resta disomogenea la copertura della prima fonte diretta.                                                                                                                                                               |
| P2-02   | Cutoff, campo, diffusione, deposito, validazione e timestamp delle versioni distinti. La lettura «come conosciuto allora» è riproducibile dalle versioni registrate dopo l’attivazione. Storico retrospettivo parziale prima dell’archiviazione.                                                                                  |
| P2-03   | Intervallo della copertura e differenze di scenario visibili. Una soglia di freschezza uniforme richiede una decisione metodologica; i dati territoriali restano consultabili con le date effettive.                                                                                                                              |
| P2-04   | Distinzione tra attuazione legislativa ed esiti e nuova evidenza sui casi verificati. Rimangono da esaminare le schede senza data e i documenti d’attuazione. La correzione redazionale alla scheda PD compare nell’export statico; per una revisione DB precedente va confermato il testo nel flusso editoriale.                 |
| P2-05   | Test prima/durante/dopo su preview runtime locale e test del file export in pausa. Zero modifiche a calendario, cache o domini di produzione. La protezione degli URL storici e gli intermediari esterni richiedono una prova Vercel con il calendario reale.                                                                     |
| P2-06   | Campione PCM 14438 riconciliato, quota Noi Moderati 0,8 in 14442 attribuita al diffusore, pubblicazioni e depositi separati per −3/−4/−5.                                                                                                                                                                                         |

Fonti del controllo Only Numbers e della quota trascritta. [Archivio PCM](https://www.sondaggipoliticoelettorali.it/ListaSondaggi.aspx?st=SONDAGGI) · [Puntata Rete 4](https://mediasetinfinity.mediaset.it/video/realpolitik/venerdi-4-dicembre_F314705801004001) · [BiDiMedia](https://sondaggibidimedia.com/sondaggio-only-numbers-3-dicembre-2026/) · [Libero, 4 dicembre](https://www.liberoquotidiano.it/news/politica/sondaggio-ghisleri-fdi-davanti-a-tutti-a-sinistra-ce-un-crollo-importante/) · [Fanpage](https://www.fanpage.it/politica/sondaggi-politici-schlein-sorpassa-conte-alle-primarie-campo-largo-ancora-in-vantaggio-sul-centrodestra/)

### Comandi e fonti di prova

```powershell
python docs/audit-2026-12-09/compare.py <cartella-cattura-originale> <cartella-output>
python -m pipeline.quality_it --output-dir .local/quality-final
python -m pipeline.build_municipal_projection --download --check
python -m pipeline.program_parliamentary_votes --check
python -m pipeline.program_catalog --check
python -m pytest -q
node scripts/publication-static-assets.mjs --check
pnpm test
pnpm build
pnpm test:e2e
$env:VERCEL_ENV = 'preview'
pnpm build:runtime
node scripts/verify-pause-preview.mjs
Remove-Item Env:VERCEL_ENV
pnpm build:runtime
node scripts/verify-publication-runtime.mjs
```

Per replicare il confronto con l’HTML originale, aggiungere `--polls-html <file>` alla prima riga. L’audit iniziale riproduce 63 punti e 765 valori del grafico pubblico, con scarti inferiori a 10⁻¹⁰ pp. Il comando produce `before.json` e `after.json`. Il gate qualità del repository controlla gli snapshot statici separatamente (65 rilevazioni) e registra sei avvisi su quote non espresse e copertura temporale. Il file [riscontro-rilevazioni.csv](riscontro-rilevazioni.csv) conserva il riscontro per singola onda.

La migrazione è stata provata con PGlite e 13 asserzioni SQL, inclusi CAS, staging di un bundle isolato, rifiuto delle scritture anonime e rollback. Lo smoke runtime usa una fixture RPC per confrontare byte, ID e checksum dei download V1 e versionati. I test pgTAP restano da eseguire su Supabase di collaudo. La verifica di finestre e cache usa un calendario fittizio. Il matching riga per riga delle fonti visuali o inaccessibili, Europee 2024 e regionali per un nuovo modello, l’accuratezza a risultato elettorale e gli atti d’attuazione per tutte le schede restano aperti. Il piano degli interventi successivi è nella [roadmap funzionale](roadmap.md).
