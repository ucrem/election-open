# Candidata territoriale F

Versione `hybrid-swing-v1`. Il modello usa il 75% dello swing uniforme e il 25% della quota nazionale, seguito dal riequilibrio sui totali storici dei comuni e sui target ponderati nazionali. Per la lista senza risultati storici usa un profilo iniziale proporzionale ai voti validi. Il profilo sintetico esistente per Futuro Nazionale resta nel dataset storico solo per la compatibilità con il modello in uso. Nel candidato il suo contributo storico è azzerato prima del calcolo.

Il ramo contiene una candidata in Preview. L'opzione runtime `ELECTIONOPEN_TERRITORIAL_MODEL=hybrid-swing-v1` ha effetto quando `VERCEL_ENV=preview`. Il controllo della versione viene dal server e accompagna il fit che usa la mappa lato client. Una Preview con l'opzione disattivata serve il modello pubblicato. Il percorso di produzione usa il modello pubblicato. Il perimetro statistico e le corrispondenze delle liste sono descritti nella [PR di ricerca](https://github.com/ucrem/election-open/pull/29).

## Dati e manifest

Per generare l'archivio candidato a input immutati, fornire i file Eligendo 2022 e Istat 2026 già identificati nella pubblicazione di base. Il generatore conserva gli asset pubblici, rifiuta una directory di destinazione in `public/` e scrive i tre file del candidato nella directory di prova. Il comando con `--check` confronta tutti e tre i file, incluso il gzip. Il confronto del manifest verifica i 18 checksum della pubblicazione di riferimento, rigenera i tre digest cambiati, confronta i target e conserva l'impronta delle rilevazioni usate. `<cattura>` contiene il manifest e tutti gli asset scaricati nella stessa verifica della pubblicazione precedente.

```sh
python -m pipeline.build_municipal_projection camera22.csv istat26.zip --hybrid-preview-output .local/hybrid-candidate
python -m pipeline.build_municipal_projection camera22.csv istat26.zip --hybrid-preview-output .local/hybrid-candidate --check
node scripts/prepare-territorial-preview.mjs <cattura> .local/hybrid-candidate
```

Per un collaudo del bundle archivistico su Supabase, registrare il candidato con un puntatore separato per il nuovo bundle. I puntatori correnti e i download storici restano disponibili. Il runtime pubblico abilita i dati ospitati e la Preview usa il dataset locale per il collaudo dell'interfaccia. Queste prove coprono due percorsi distinti. Un eventuale rilascio dopo approvazione richiederà un manifest costruito sul deployment effettivo. Il rollback ripristina il deployment precedente, che seleziona la pubblicazione precedente dal proprio bundle.

Il risultato delle politiche 2018 sostiene la prosecuzione del collaudo. La superiorità di F varia in base alla metrica e al crosswalk. L'accuratezza del profilo di Futuro Nazionale rimane priva di una verifica diretta. La promozione richiede una decisione sulla qualità delle stime e un riesame dei risultati.
