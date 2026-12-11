# Candidata territoriale D

`ipf-proportional-v1` inizializza il fit con il voto storico di ciascun gruppo più la quota target moltiplicata per i voti validi del comune divisi per la media dei voti validi nel perimetro. La massa complessiva del contributo iniziale è la stessa del modello C. Il riequilibrio conserva i totali comunali e usa la stessa soglia nazionale di 0,01 voti per lista. Il confronto archivistico usa la pubblicazione [14c8e8dd…](https://www.electionopen.com/publication/it/14c8e8dd8919a2eacc02741084dd7886475388f95d10d336224616f9fcd28827/), i depositi 14464, 14477, 14480 e 14482, i voti Camera 2022 e i confini Istat 2026. La Home continua a usare le due basi interattive già previste. Il simulatore usa i target nazionali, comprese le liste senza profilo.

## Profili territoriali e copertura

I gruppi con una base di voto comparabile possono avere una stima pubblica. Il raggruppamento delle liste di centro e quello delle altre liste conservano il significato delle rispettive categorie storiche. Una componente del raggruppamento non acquisisce una stima locale individuale. Il criterio vale per tutti i gruppi, indipendentemente da orientamento e alleanza. In questa fotografia riguarda Futuro Nazionale. Le distribuzioni ricavate da altri partiti appartengono agli scenari di ricerca.

Per una lista senza profilo, il voto nazionale entra nel riequilibrio come massa tecnica. I download riportano l’elenco `unattributedGroups`, la posizione corrispondente a `null` in `shares` e la riserva aggregata in `unattributedShare`. È possibile riconciliare il denominatore usando quote pubblicabili e residuo, entro l’arrotondamento a quattro decimali. Anche quando il residuo coinvolge una sola lista, descrive la massa tecnica del riequilibrio. Il fit può far variare tale massa da un comune all’altro. Le graduatorie riportano una prima lista solo quando supera tutte le altre quote pubblicabili e la somma non attribuita. In caso di parità o di primato indeterminabile `id` e `share` sono nulli. Il criterio riguarda i risultati condizionati al modello e non quantifica la sua incertezza.

Le 74 geometrie valdostane senza voto di lista comparabile rimangono nel download comunale senza risultato proiettato. Gli aggregati sommano i conteggi stimati nei comuni coperti. La Valle d’Aosta non ha una proiezione provinciale o regionale. I livelli coperti sono 109 province ed equivalenti e 19 regioni.

## Riscontri

| Prova fuori campione per la geografia di destinazione | Comuni | MAE C (pp) | MAE D (pp) |
| ----------------------------------------------------- | -----: | ---------: | ---------: |
| Camera 2018, corrispondenze strette                   |  7.816 |      11,60 |       4,77 |
| Camera 2022, tre sondaggi                             |  7.771 |       5,85 |       2,88 |
| Europee 2024, un sondaggio                            |  7.869 |       6,52 |       3,22 |

Il replay usa l’inizializzazione e il fit della candidata e le configurazioni congelate della [PR #29](https://github.com/ucrem/election-open/pull/29). Il residuo nazionale massimo di D nelle tre prove è 0,00569 voti. I risultati sono retrospettivi, con una sola onda pre-elettorale nel 2018 e nel 2024. Il backtest misura la soluzione numerica prima della regola editoriale sulle quote non attribuibili.

Il confronto archivistico ha verificato 78.220 coppie lista–comune su 7.822 comuni, tutte le somme locali e gli aggregati. Il residuo nazionale di D è 0,00099 voti. In 44 comuni cambia la prima lista esposta rispetto a C. Tra i profili pubblicabili gli scostamenti medi assoluti sono 0,63 pp per FdI e 0,35 per il PD. Per FdI il massimo è +4,94 pp a Val Rezzo, su 66 voti validi, e il 95º percentile è 1,73 pp. Per il PD il massimo assoluto è −2,43 pp a Santa Elisabetta, su 1.114 voti validi. La media assoluta su tutte le celle diagnostiche è 0,43 pp sotto 500 voti di origine e 0,36 pp negli altri comuni.

Sostituire nel solo D il profilo FdI/Lega con il seme proporzionale sposta FdI di 0,62 pp in media assoluta e di 1,69 pp al 95º percentile. Il PD varia in media di 0,35 pp. Rispetto a un secondo controllo che blocca la massa non attribuita a una quota identica in ogni comune, la media assoluta è 0,047 pp per FdI e 0,030 per il PD. I massimi sono rispettivamente 0,44 e 0,46 pp. La scelta del trattamento della massa residua incide anche sulle liste con profilo.

## Rigenerazione e rilascio

```sh
python -m pipeline.build_municipal_projection camera22.csv istat26.zip --baseline-only
python -m pipeline.build_municipal_projection camera22.csv istat26.zip
node scripts/publication-static-assets.mjs
python -m pipeline.audit_territorial_d .local/production-c .local/ipf-d-audit
python -m pipeline.replay_territorial_d <checkout-ricerca> <fonti-elettorali>
pnpm exec vitest run src/lib/territorial-projection.test.ts
```

Il confronto esporta il CSV completo e un riepilogo per lista. Il test TypeScript confronta tutte le quote e i risultati aggregati con i download Python per gli stessi depositi e controlla i target per le due basi interattive locali. Il manifest identifica il modello con `projectionModelVersion` e include gli hash di quattro file territoriali rigenerati. Per il rilascio serve registrare il bundle D con un puntatore separato e dimostrare la lettura del bundle e della pubblicazione precedente in staging. Il rollback seleziona il deployment C e il suo puntatore esistente. Conservare il manifest e i quattro asset del deployment precedente come unità, perché i download territoriali usano percorsi del bundle e i metadati storici rimangono versionati per ID.
