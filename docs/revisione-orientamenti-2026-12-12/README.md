# Candidata ElectionOpen · classificazioni politiche

Versione `orientation-v2`, in revisione dal 12 dicembre 2026. La data di introduzione resta vuota fino all’approvazione indipendente. Il pannello della candidata aggrega le intenzioni di voto secondo la classificazione dei partiti e delle liste. Usa il totale delle scelte espresse, compreso il residuo.

- [Anomalie residue e decisioni principali](anomalie-residue.md)
- [Diff delle attribuzioni](diff-registro.json) e [diff delle schede con ricalcolo dei 253 giorni](diff-storico.json)
- [Sensibilità delle fasce LRGEN](sensibilita.md) e [risultati numerici](sensibilita.json)
- [Registro usato dall’applicazione](../../data/it/political-orientation-v2.json) e [storico v1 per il rollback](storico-v1.json)

## Come leggere il registro

Ogni soggetto ha un ID. Partiti, altre organizzazioni politiche, liste congiunte e coalizioni di programma sono distinti. Le sigle riconosciute sono alias esatti dell’opzione del sondaggio. Un ID di lista non trasferisce alcuna quota ai componenti. Le coalizioni sono escluse dal grafico per orientamento. Ogni attribuzione registra macroarea, famiglia, evidenze, validità, stato documentale e versione. La scheda mantiene l’autodefinizione statutaria e, quando pertinente, lo schieramento elettorale in campi propri.

Le fonti indicano anno dell’osservazione scientifica e data di pubblicazione quando verificati. La validità determina quali rilevazioni entrano nel ricalcolo. Il 1° dicembre 2025 è il limite convenzionale della ricostruzione delle onde confrontate. Gli intervalli storici CHES usano la precisione dell’anno e sono marcati come finestre di osservazione. L’8 febbraio 2026 è la decorrenza di Futuro Nazionale, legata alla costituzione pubblicamente documentata. Il 5 novembre 2026 è la decorrenza della lista annunciata Il Centro–Azione. Per Casa Riformista–Italia Viva il 15 giugno è un riferimento documentale per la denominazione. Il replay usa soltanto righe esplicitamente congiunte. Le date convenzionali servono al calcolo e la data di adozione della metodologia è un campo a parte.

Il diff storico riporta tutte le righe il cui ID o la cui macroarea cambia e conserva entrambe le versioni per tutti i giorni. La chiave degli array è `left, centre, right, unclassified`. Il manifest di input fissa URL e impronte SHA-256 dei file di produzione. Finestre, ponderazione, intenzioni di voto, composizioni di coalizione e quesiti diretti continuano a usare i dati pubblicati. Il rollback può ripristinare il codice originale dal commit indicato nello storico v1 insieme alla pubblicazione fissata nel manifest.

## Riproduzione

Dalla radice del repository, con Python 3.13:

```powershell
$review = "docs/revisione-orientamenti-2026-12-12"
python "$review/riproduci-ches.py" .local/ches --download --output "$review/risposte-ches-2024-italia.json"
python "$review/ricalcola.py" .local/orientation-input --download
$env:ELECTIONOPEN_ORIENTATION_INPUTS = (Resolve-Path .local/orientation-input).Path
pnpm test
```

[Asset CHES, versioni e checksum](fonti-ches.json) · [Medie riprodotte dalle risposte originali](risposte-ches-2024-italia.json) · [Pubblicazione fissata per i sondaggi](input-storico.json). I file originali CHES sono recuperati dalle fonti degli autori. L’indice delle liste e il codebook Manifesto Project sono stati consultati. L’acquisizione e la verifica del dataset completo restano aperte.
