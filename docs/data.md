# Data and methodology

## Italian party directory

The directory imports names and links to statutes from [Part One of the national register maintained by the Italian Parliament](https://www.parlamento.it/1063). The snapshot covers this register rather than ballot access or current parliamentary representation. Entries with an explicit cancellation from the register are excluded. Annual public-financing exclusions are treated independently.

The JSON records the download date, source and SHA-256 digest. The current source contains an unnamed duplicate of registration 74/IR. The named entry is retained using the denomination confirmed by the [Commission's 2025 decision](https://www.parlamento.it/application/xmanager/projects/parlamento/file/repository/commissione_trasparenza_partiti/deliberazioni_modifiche/Deliberazione_7_maggio_2025_n._57-VAR.pdf). The missing name for 76/IR is sourced from its [official statute notice](https://www.gazzettaufficiale.it/eli/id/2025/07/23/25A03938/SG).

Run `python -m pipeline.fetch_parties` to refresh the snapshot locally. The manual **Refresh Italian party register** workflow produces a JSON artifact for review. The dashboard reads the checked-in JSON at build time. Official names and document links retain their source attribution. The synthetic dataset license applies to the demo data.

The party directory shows the registered denomination, registration number and statute in each party’s detail panel. The panel links to the source behind each party symbol, including monochrome marks from statutes and emblems reproduced from dated public electoral notices. A party added to the register can use initials until a symbol is sourced. Political orientation and individual polling figures appear when the project has sourced data for the party. The polling filter selects parties with an individual average. The detail panel plots the available averages and lists the archive deposits behind the latest point. Party links use the stable register ID in the URL fragment so the drawer can open on the static site.

The [party details snapshot](../public/data/v1/it/party-details.json) joins to the register by party ID. Headquarters link to the party’s published address or to the relevant page of its registered statute. Leadership entries record named officeholders and their documented roles. The legal representative is labelled explicitly where the source identifies that role. Fields without sufficiently clear sources are shown as pending verification. Review this snapshot separately when refreshing the register.

Each profile links to the party's official website or a verified archived copy. ElectionOpen assigns political alignments using documents that substantiate the position of the party itself, such as a founding manifesto, a programme or a resolution by party leadership. The profile links to the specific document by name. Where the documentation supports a historical alignment only, the profile labels it accordingly. Partito Democratico links to its [values manifesto](https://partitodemocratico.it/manifesto-dei-valori/) and Azione to its [2025 congress motion](https://www.azione.it/mozione-nati-per-correre/).

## National polls used in party cards

The [national polling snapshot](../public/data/v1/it/national-polls.json) extracts figures and methodology metadata from poll reports filed with the [Italian Presidency of the Council of Ministers](https://www.sondaggipoliticoelettorali.it/). The initial snapshot contained nine reports published from November 11 to December 2, 2026. Each record includes the archive deposit number and the PDF's SHA-256 digest. The project republishes selected facts and its own calculations with attribution. Original charts, report files and logos are available from the source.

The figures are national voting intentions among respondents expressing a voting intention. The vote-share rows used in the party cards exclude abstentions, undecided responses, coalition subtotals, and measures of potential support. SWG measures the parties under the coalition configuration it specifies in its routine question. The initial selection uses SWG, YouTrend and Only Numbers. The November 28 Ipsos Doxa report also incorporates a historical interview archive, so this snapshot excludes it from the sample-weighted calculation.

The daily refresh reads the Presidency's public listing and question pages for SWG/La7, YouTrend/Sky TG24 and the recognised Only Numbers programmes. It checks the national adult population, fieldwork dates, sample and ballot type. These are allowed source series. Additional publishers can be reviewed where the questionnaire, denominator and reuse conditions are documented. Deposits are identified by the filename on the archive's PDF download. The checksum records the retrieved PDF bytes, which can differ between downloads of the same archive edition. Party votes remain distinct from a separately asked coalition ballot.

The refresh rechecks known deposits encountered in the scan. A change to ballot content, sample, fieldwork or other material metadata keeps the prior edition in place and generates an entry in the workflow's `poll-revisions.json` report. The importer also withholds new IDs that appear to republish the same ballot or revise the same wave from the same commissioner. For each disputed entry, compare the two source documents by deposit ID and archive checksum. Once resolved, record the reason and the adopted edition in a regular reviewed change with the regenerated projection. Automatic runs append admitted deposits. They preserve older records.

Run `python -m pipeline.fetch_polls --dry-run` to preview changes. The default scan overlaps the previous retrieval by seven days and reads up to five listing pages. An extended scan can specify `--since YYYY-MM-DD` and `--pages N`. When new reports are eligible, `python -m pipeline.fetch_polls` updates the snapshot once per deposit. Run `python -m pipeline.build_municipal_projection --download` afterwards to recompute the map and simulator inputs from the two pinned official baseline files.

Each date uses the most recent fieldwork ending in its inclusive 21-day window for each pollster, among polls published by that date. For each party, the mean is weighted by the declared size of each contributing poll's full sample. A poll contributes only when it reports the party separately. As a result, the number of sources varies by party. The party drawer records a point when the set of contributing polls changes and shows a sparkline when two such points are available. Cards report the change between the two latest distinct averages in percentage points, rounded to one decimal place after subtraction.

Party matches use the register's IDs. A poll's separately reported ballot description can be mapped to its party, including Lega to Lega per Salvini Premier and the [Avanti PSI label](https://www.partitosocialista.it/elezionitrasparenti/) to the Partito Socialista Italiano. Alleanza Verdi e Sinistra is identified as a single dated ballot option by the [electoral list register](../data/it/electoral-lists.json). The combined Azione–Il Centro and Italia Viva–Casa Riformista entries and the Sindaci d’Italia–Sud chiama Nord federation remain attributable to their original source row.

The overview shows the eight leading separately identified parties and lists and each option's pollster count. The party directory remains the national register. The political-orientation breakdown normalises each complete selected ballot to 100% and allocates every row once, including an explicit unclassified category for residuals and options without a dated assignment. It weights the normalised ballots by full sample size and requires two canonical pollsters. For dated individual-party assignments, the methodology and the breakdown use the same alignments and source documents as the directory. Electoral lists have their own dated assignments.

The party comparison chart defaults to the 12 calendar months ending on the latest publication date. It also offers three- and six-month views. Its [historical snapshot](../public/data/v1/it/national-polls-history.json) contains additional SWG surveys for La7 and YouTrend surveys for Sky TG24 from the same official archive. Each record includes its deposit number, the PDF checksum and the reported figures. Historical entries use voting intention questions with a single eligible ballot in the report, published national sample sizes and a separately reported share of respondents without an expressed intention. Coverage depends on the available reports. Each point applies the same 21-day aggregation and individual-party matching as the cards. The chart connects available estimates for each party with straight segments. Markers identify estimates calculated on publication dates.

The 30-day chart subtracts the average recomputed from all eligible reports 30 days before the latest publication from the current average. It covers the six highest-ranked parties with a value at both endpoints. The firm comparison shows the latest eligible study for each firm contributing to the current national average and plots the separately reported share for the selected party. The spread is the difference between the lowest and highest estimates in those studies. The monthly chart counts distinct archive reports by publication month within the 12-month period. The first and last calendar months can be partial.

In the party comparison, each summary tile shows the last observed average for that party in the selected window. Its change uses the first and last observed averages in that window. The chart shares one percentage axis across the visible series and adjusts its bounds to the selected data.

The polling average list labels the current 21-day fieldwork window above the rows. The sparklines on the overview cards and in that list use the same 12-month timeline as the main comparison and a shared time axis. Each sparkline uses its own vertical range and starts at its first available estimate in the window. Row changes in the polling average list compare the two latest distinct averages, drawing on the archive if there is only one recent estimate.

## Demo polling dataset

The initial Italy dataset has contest ID `national-demo` and a `synthetic` marker. Polls, groups, pollsters and dates are fictional examples. The pipeline accepts only that data kind.

## Version 1 artifact

| Field                | Meaning                                                                                                                       |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `schemaVersion`      | Breaking contract version, reflected in the file path.                                                                        |
| `kind`               | Data category. This release publishes `synthetic`.                                                                            |
| `country`, `contest` | Two-letter country code and a stable contest identifier.                                                                      |
| `lists`              | Ordered list identifiers. Vote-share arrays use this order.                                                                   |
| `polls`              | Individual shares in percentage points, stable poll and source IDs, sample sizes, fieldwork end dates, and publication dates. |
| `method`             | Aggregation method identifier, version, and window length.                                                                    |
| `series`             | Dated estimates and the eligible poll count at each point.                                                                    |
| `inputSha256`        | SHA-256 digest of the original JSON bytes.                                                                                    |

## Rolling average

For each publication date, include polls published on or before that date with fieldwork ending in the 21-day inclusive window. Calculate each list’s average by multiplying each eligible share by its survey sample size, summing these products, and dividing by the total sample size. Publish only dates with at least one eligible poll. The JSON rounds estimates to four decimal places, and the interface renders one decimal place.

The statistic summarizes the input polls. Sample size serves as a simple weight. The model omits house effects, sampling design, correlated samples, uncertainty intervals, and probability forecasts.

## Governability bonus scenario

The electoral law card uses a direct coalition-ballot question from fieldwork that ended within the last 21 days in Europe/Rome. The optional `coalitionBallot` field records its results independently of party shares. The [December 2 YouTrend survey for Sky TG24](https://tg24.sky.it/politica/2026/12/02/sondaggio-primarie-centrosinistra-schlein-conte), official deposit 14482, supplies the separate national question. The scenario applies its published shares to both chambers. A residual category that could include the leader makes the outcome indeterminate. The assessment uses a point estimate, and the UI has a separate state for an expired question.

The card displays shares normalised proportionally to 100%. Largest remainders allocate 10,000 hundredths of a percentage point so the visible total is exactly 100.00%. The displayed lead is the difference between the displayed shares. Threshold checks use the originally reported shares.

Under [Law No. 180 of October 9, 2026](https://www.gazzettaufficiale.it/eli/id/2026/10/09/26G00201/sg), the same list or coalition must lead nationally and receive at least 42% of valid votes in each chamber. The card tests those vote requirements. It states the statutory bonus of 70 Chamber seats and 35 Senate seats, subject to statutory caps. The card leaves constituency allocation and final seat totals outside this scenario.

## Seat simulator

The simulator starts from the same published national polling targets and ballot groups as the municipal projection. The user can set relative vote weights for each group and reset to the polling snapshot. Divide each group's votes by total votes, multiply by the selected chamber size, and take each quota's integer portion. Allocate the remaining seats in order of largest fractional remainder. Ties use dataset list order. With zero total votes, the simulator produces zero allocated seats and asks for positive input.

The Chamber and Senate simulations use 400 and 200 elective seats respectively, as documented by the [Italian Chamber of Deputies](https://temi.camera.it/leg19DIL/temi/19_tl18_riforme_costituzionali_ed_elettorali.html). The same hypothetical nationwide proportional model is used for both chambers, with no electoral threshold, coalitions or geographic seat rules.

## Territorial polls

The [territorial polling snapshot](../public/data/v1/it/territorial-polls.json) records the leading party reported for a general-election voting-intention poll and its ballot scenario. The map uses the latest available fieldwork for each geographic unit. Colour follows the leading party's broad political orientation. Areas without a poll at their own geographic level appear in grey.

The [Presidency of the Council of Ministers' archive](https://www.sondaggipoliticoelettorali.it/) provides the reports for Lazio (13987), Tuscany (14122), Liguria (14347) and Campania (14481). The snapshot records the SHA-256 digest of each report and links to the published result. The sample size refers to the full survey. Liguria's report includes oversampling in provincial capitals.

In Sicily, EMG conducted 1,000 interviews for Noi Moderati from November 16 to 19, 2026. The snapshot uses the general-election question with a joint centrist list. [BlogSicilia](https://www.blogsicilia.it/palermo/tempo-sondaggi-roma-palermo-centrosinistra-sorpasso-nazionale-centrodestra-tiene-sicilia-coalizione-governo-resta-avanti/1332438/) and [MondonuovoNews](https://mondonuovonews.com/lupi-per-le-regionali-sicilia-la-lista-noi-moderati-dc-udc-vale-il-9/) report the same 20.5% for Movimento 5 Stelle. These are press accounts of a single poll.

As of December 6, 2026, the map has five regional polls. The map shows the fieldwork dates because coverage is drawn from different months.

## Chamber of Deputies 2022 archival data

The [archival snapshot](../public/data/v1/it/camera-2022-territorial.json) uses the [municipal list vote file](https://dait.interno.gov.it/documenti/opendata/catalogoagid/camera-2022-Italia-livcomune.csv) for the September 25, 2022 Chamber election from the Ministry of the Interior (DAIT / Eligendo), published [under CC BY 4.0](https://www.dati.gov.it/node/view-dataset/dataset?id=caca3eec-122a-4668-a75b-3a2426ce3ae6). It counts direct list votes from `VOTILISTA`. Valle d'Aosta used a single-member contest and has no list-vote rows in this file.

The import joins municipal names within each region against the Istat 2026 municipal layer and uses [Istat's administrative changes](https://www.istat.it/wp-content/uploads/2024/09/Novita-2026-2017.pdf) to resolve earlier names and merged municipalities. Each vote row is counted once, including separate district rows for split municipalities. The import checks coverage outside Valle d'Aosta and uses current provincial boundaries, including the 2026 Sardinian reorganisation.

Run `python -m pipeline.build_camera_2022 path/to/camera.csv path/to/boundaries.zip` with the original municipal vote CSV and the same Istat archive used to build the map. Add `--check` to verify the generated JSON against the checked-in artifact.

## Municipal projection

The projection uses the same Chamber list votes and the [national polling snapshot](../public/data/v1/it/national-polls.json). For each pollster it takes the latest fieldwork in the 21-day window that reports all projection groups, groups comparable ballot options, normalises the results to 100%, and weights polls by their sample sizes. Azione, Italia Viva and Il Centro form one group because the source ballots and the 2022 lists report them in different combinations. Smaller or non-comparable lists form a combined residual group. If the window has no comparable ballots, the map and simulator retain the last dated projection.

Iterative proportional fitting starts with the 2022 municipal profile and alternates between matching the national polling shares and preserving the 2022 total list votes in each municipality. These totals act as weights, with no turnout forecast. Futuro Nazionale uses a starting profile derived from Fratelli d’Italia and Lega. Each municipality also receives one national-share-weighted pseudo-vote across the groups so a historical zero stays eligible for a positive share. Provincial and regional results sum the fitted municipal vote weights before computing shares. Valle d’Aosta has 74 municipalities with a single-member contest and no comparable 2022 list vote, leaving 7,822 municipalities with a projection.

Run `python -m pipeline.build_municipal_projection path/to/camera.csv path/to/boundaries.zip` with the same input files. It writes the [regional and provincial summary](../public/data/v1/it/municipal-projection-summary.json) and the [municipal map data](../public/data/v1/it/municipal-projection.json). The summary records the national cutoff and contributing poll IDs. The browser requests the gzip copy of the municipal JSON when the municipal map is opened and can fall back to the original JSON. Add `--check` to compare with the committed artifacts. The map offers the projection, directly observed territorial polls, and the 2022 list results.

## Administrative boundaries

The interactive map uses Istat's generalized statistical boundaries as of January 1, 2026. The published asset combines the regions and the provinces and equivalent territorial units, retaining the original administrative identifiers. ElectionOpen scales and rounds the original projected coordinates into SVG paths. The boundaries are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Download the [generalized 2026 archive](https://www.istat.it/storage/cartografia/confini_amministrativi/generalizzati/2026/Limiti01012026_g.zip) from the [Istat source page](https://www.istat.it/notizia/confini-delle-unita-amministrative-a-fini-statistici-al-1-gennaio-2018-2/). Run `python -m pipeline.build_boundaries path/to/Limiti01012026_g.zip` to regenerate the asset. Add `--check` to compare with the committed output. The dataset includes the source URL and SHA-256 digest.

Before adding live inputs, define a source registry covering provenance, retrieval dates, reuse conditions, and how to handle corrections. Keep raw source material only where redistribution terms permit it. Use aggregate data and distinguish published polls, model estimates, simulations, and official results in both languages.

## Election program catalog

Program records describe an edition or legislature, a party or coalition, the kind of evidence, dates, bilingual summaries and original sources. Government records can include a chronology connecting an agreement, legislation, implementation documents and outcome indicators. Status belongs to each record and scope. A proposal from a party consultation or a legislative amendment is distinct from a filed election program. Government entries distinguish legislation from administrative or statistical outcomes.

The v0.3 editorial input is `data/it/program-editorial.json`. The 2022 index is derived from the Interior Ministry's official program file records. Run `python -m pipeline.program_catalog` to regenerate the downloadable snapshot and `python -m pipeline.program_catalog --check` to verify reproducibility. Updating the official historical index is an explicit `--refresh-archive YYYY-MM-DD` operation. The snapshot links to original documents and carries ElectionOpen summaries rather than republishing the original PDFs.

For the Partito Comunista dei Lavoratori, the Interior Ministry index confirms the filing and the Word download returns an access error. The archive entry links to the index and separately identifies the party’s own August 2022 publication. [Ministry index](https://dait.interno.gov.it/elezioni/trasparenza/elezioni-politiche-2022) · [Party publication](https://pclavoratori.it/7286-2/)

The party activity snapshot at `public/data/v1/it/party-activity.json` records dated evidence for the 12 months ending on its review date. The Parties directory shows registered organisations with documented activity and keeps the remaining profiles in a dedicated archive. The public program catalog includes party proposals only for subjects with documented activity. Historical election filings remain part of the 2022 election archive, and the editorial input and database seeding retain the full catalog.

The admin workflow stores successive drafts as revisions. Verification and publishing are separate transitions. The public catalog keeps serving the latest published revision while its successor is under review. Original documents and page references remain linked in the revision history.

The parliamentary vote snapshot combines official Chamber results with Senate and Chamber nominal data distributed by [Hanno votato](https://www.ilsontvote.org/it/donnees). Verified additions in `data/it/program-parliamentary-confirmations.json` come from official proceedings and the [Senate's XIX Legislature open-data archive](https://github.com/SenatoDellaRepubblica/OpenData/tree/main/Leg19). Attendance from the RDF archive is matched by sitting and vote number, and checked against the published tally. Reading outcomes are matched by act, law number and year. Run `python -m pipeline.program_parliamentary_votes` to rebuild the snapshot.

Government commitments use the optional `commitment` field for the chapter number, the bilingual statement of the commitment and its progress. The status of the underlying evidence remains in `status`. The December 8, 2026 review traces all 149 items in the 15 chapters of the filed 2022 coalition agreement. Related items can share an entry and complex items can have more than one entry. Source locators identify each item by its position within the chapter. The review used the government's [programme monitor](https://www.programmagoverno.gov.it/it/programma-di-governo-navigabile-accessibile/), with data updated November 20, 2026, and the linked legislation, implementing acts, parliamentary proceedings and administrative data. The review also links the government policy statement where applicable.

Delivery requires evidence for the scope stated in the commitment. A rule in force delivers a pledge when it puts the promised measure into effect. For a pledge to introduce a grant, eligible people being able to apply confirms delivery. Awards and extensions are subsequent milestones. A pledge that specifies an outcome requires relevant data. For commitments covering multiple actions or populations, the evidence must confirm each promised component represented by the entry. Where a programme bullet is tracked in several entries, the source locator identifies the shared bullet and each title states the component assessed. For partial measures and work in progress, `commitment.remaining` records the component, step or evidence still needed. The third Kanban column includes measures that ended without delivering the commitment (`not_delivered`) and commitments for which the sources reviewed did not show a specific intervention (`no_action_found`). Each finding applies to the scope and sources checked on `checkedOn`.
