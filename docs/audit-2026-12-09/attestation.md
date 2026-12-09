# Attuazione dell’audit del 9 dicembre 2026

## Dati e fonti

Le 45 rettifiche del termine di rilevazione sono state confrontate con il campo «a Data Realizzazione» del rispettivo rapporto PCM. Il controllo ha confrontato anche il termine in precedenza, l’inizio e la data di pubblicazione. Il registro pubblico riporta il numero di deposito, l’impronta del PDF osservato e il primo e ultimo giorno di eleggibilità modificati. La correzione di lettura protegge anche i dati già caricati nel database e lascia posto a eventuali rettifiche successive documentate. [Archivio PCM](https://www.sondaggipoliticoelettorali.it/ListaSondaggi.aspx?st=SONDAGGI)

Il riscontro dei quesiti 14314 e 14346 corregge il rilievo P1-02 del report del 9 dicembre. Entrambi chiedono per quale partito votare alle elezioni nazionali, senza condizione esplicita sulle coalizioni. Restano nel tipo voto di lista. Il deposito 14379 dichiara invece lo scenario di coalizione. Le prove coprono le due formulazioni e impediscono che l’assenza di un termine di campo venga sostituita con l’inizio.

Prima/dopo nella copia dell’8 dicembre: 49 valori storici cambiano su cinque date, con variazione massima di 0,843 pp. Il 9 febbraio M5S passa da 11,700 a 12,543 e il 18 maggio FdI da 28,500 a 27,733. Finestra, pesi, liste numeriche e cutoff corrente rimangono quelli verificati nel report. Nel collegamento diretto di Only Numbers/Realpolitik del 2–3 dicembre, una fonte secondaria segnala la pubblicazione, ma deposito e nota primaria richiedono riscontro. Le cinque onde nazionali e la Sicilia senza ID ufficiale restano documentate nella matrice. Le tre differenze di data dipendono da due campi consegnati separatamente, uno del diffusore e uno del deposito. [Only Numbers, segnalazione del 9 dicembre](https://sondaggibidimedia.com/sondaggio-only-numbers-3-dicembre-2026/)

I metadati desunti dalla revisione sono in `poll-source-metadata.json`, con basi, date, tipi di quesito e fonte puntuale. Un valore nullo rappresenta un dato che non si può documentare. Il peso di un singolo istituto descrive sempre il campione totale dichiarato. Il raggruppamento territoriale riconosce «Il Centro di Calenda» a partire dal campo EMG confermato, senza ancorarlo a una singola anagrafica o ricalcolare i target della proiezione datata 2 dicembre.

## Ripristino

Annullare il commit della rettifica ripristina insieme dataset statico e correzione in lettura. Il registro dichiara quali date e depositi sono coinvolti. Per correzioni successive, usare una nuova rettifica verificata quando cambia un deposito già pubblicato.
