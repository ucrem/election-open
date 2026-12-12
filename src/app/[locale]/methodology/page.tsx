import {
  ArrowDownToLine,
  ArrowUpRight,
  BookOpen,
  Database,
  LineChart,
  Map,
  Scale,
} from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CoalitionEvidence } from "@/components/coalition-evidence";
import { OutboundLink } from "@/components/outbound-link";
import { SiteHeader } from "@/components/site-header";
import { Card } from "@/components/ui/card";
import { coalitionAverage, coalitionTotals } from "@/lib/coalition-average";
import { datasetPath } from "@/lib/dataset";
import { ballotOptionId } from "@/lib/electoral-lists";
import { formatDate } from "@/lib/date-format";
import { electoralLawUrl } from "@/lib/electoral-law-guide";
import { geographySource } from "@/lib/geography";
import { isLocale, messages } from "@/lib/messages";
import { methodologySections } from "@/lib/methodology";
import { methodologyContent } from "@/lib/methodology-content";
import {
  municipalMapPath,
  municipalVotesPath,
  municipalProjection,
} from "@/lib/municipal-projection";
import {
  nationalPolling,
  nationalPollingHistoryPath,
  nationalPollingPath,
  pollingWindowStart,
  latestPublishedPoll,
  latestPollsAt,
} from "@/lib/party-polling";
import { partyRegister, partyRegisterPath } from "@/lib/party-register";
import {
  nationalMacroarea,
  orientationRegister,
} from "@/lib/political-orientation-register";
import { pollingOptions } from "@/lib/polling-options";
import { pageMetadata } from "@/lib/seo";
import { sitePolling } from "@/lib/site-polling";

type Props = { params: Promise<{ locale: string }> };

const officialSources = {
  polls: nationalPolling.sourceUrl,
  parties: partyRegister.source.url,
  elections: municipalProjection.baselineCatalog,
  boundaries: geographySource,
};

const downloads = {
  national: nationalPollingPath,
  history: nationalPollingHistoryPath,
  territorial: "/data/v1/it/territorial-polls.json",
  projection: municipalMapPath,
  projectionBaseline: municipalVotesPath,
  results: "/data/v1/it/camera-2022-territorial.json",
  parties: partyRegisterPath,
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return pageMetadata(locale, "methodology");
}

export default async function MethodologyPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const {
    current: nationalPolling,
    analytics: { averages: partyPolling, currentPolls, latest },
  } = await sitePolling();
  const text = messages[locale];
  const copy = methodologyContent[locale];
  const latestPoll = latestPublishedPoll(currentPolls);
  const averageCohort = latestPollsAt(currentPolls, latest);
  const number = new Intl.NumberFormat(text.snapshotDateFormat, {
    useGrouping: "always",
    maximumFractionDigits: 2,
  });
  const precise = new Intl.NumberFormat(text.snapshotDateFormat, {
    maximumFractionDigits: 4,
  });
  const percent = new Intl.NumberFormat(text.snapshotDateFormat, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const dates = new Intl.DateTimeFormat(text.snapshotDateFormat, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const ranked = [...partyPolling].sort(
    ([, a], [, b]) => b.current.share - a.current.share,
  );
  const example =
    ranked.find(([, { current }]) => current.documents.length > 1) ?? ranked[0];
  const examplePolls = example
    ? nationalPolling.polls.flatMap((poll) => {
        if (!example[1].current.documents.includes(poll.documentId)) return [];
        const result = poll.results.find(
          (row) => ballotOptionId(row, poll.fieldworkEnd) === example[0],
        );
        return result
          ? [
              {
                poll,
                share: result.share,
                weighted: result.share * poll.sampleSize,
              },
            ]
          : [];
      })
    : [];
  const weightedTotal = examplePolls.reduce(
    (sum, { weighted }) => sum + weighted,
    0,
  );
  const sampleTotal = examplePolls.reduce(
    (sum, { poll }) => sum + poll.sampleSize,
    0,
  );
  const exampleName =
    example && pollingOptions.find(({ id }) => id === example[0])?.name;

  return (
    <>
      <SiteHeader locale={locale} page="methodology" />
      <main id="content" className="page-shell methodology-page">
        <header className="methodology-hero">
          <div>
            <BookOpen
              size={23}
              className="methodology-hero-icon"
              aria-hidden="true"
            />
            <h1>{text.methodology}</h1>
            <p>{copy.description}</p>
          </div>
          <div className="methodology-hero-dates">
            <span>{copy.dataAcquired}</span>
            <time dateTime={nationalPolling.retrievedOn}>
              {formatDate(
                text.snapshotDateFormat,
                nationalPolling.retrievedOn,
                { dateStyle: "long" },
              )}
            </time>
            <a className="quiet-button" href="#downloads">
              <Database size={16} aria-hidden="true" />
              {copy.sections.downloads}
            </a>
          </div>
        </header>

        <div className="methodology-layout">
          <nav className="methodology-index" aria-label={copy.index}>
            <h2>{copy.index}</h2>
            <ul>
              {methodologySections.map((id) => (
                <li key={id}>
                  <a href={`#${id}`}>{copy.sections[id]}</a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="methodology-sections">
            <Card
              id="sources"
              className="methodology-section"
              aria-labelledby="methodology-sources-title"
            >
              <h2 id="methodology-sources-title">
                <Database size={19} aria-hidden="true" />
                {copy.sections.sources}
              </h2>
              <p>{copy.sourcesIntro}</p>
              <ul className="methodology-source-list">
                {(
                  Object.keys(
                    officialSources,
                  ) as (keyof typeof officialSources)[]
                ).map((key) => (
                  <li key={key}>
                    <OutboundLink href={officialSources[key]}>
                      <span>
                        <strong>{copy.officialSources[key].title}</strong>
                        <small>{copy.officialSources[key].detail}</small>
                      </span>
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </OutboundLink>
                  </li>
                ))}
              </ul>
            </Card>

            <Card
              id="polling-average"
              className="methodology-section"
              aria-labelledby="methodology-average-title"
            >
              <h2 id="methodology-average-title">
                <LineChart size={19} aria-hidden="true" />
                {copy.sections["polling-average"]}
              </h2>
              <p>{copy.averageIntro}</p>
              <ol className="methodology-steps">
                {copy.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>

              {example && exampleName && sampleTotal > 0 && (
                <div
                  className="methodology-example"
                  aria-labelledby="methodology-example-title"
                >
                  <div className="methodology-example-heading">
                    <div>
                      <h3 id="methodology-example-title">
                        {copy.exampleTitle} · {exampleName}
                      </h3>
                      <p>
                        {dates.formatRange(
                          new Date(pollingWindowStart(example[1].current.date)),
                          new Date(example[1].current.date),
                        )}
                      </p>
                    </div>
                    <div className="methodology-example-result">
                      <span>{copy.exampleResult}</span>
                      <strong>
                        {percent.format(example[1].current.share / 100)}
                      </strong>
                    </div>
                  </div>
                  <div
                    className="methodology-example-table table-scroll"
                    tabIndex={0}
                    role="region"
                    aria-labelledby="methodology-example-title"
                  >
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">{text.pollingSource}</th>
                          <th scope="col">{text.voteShare}</th>
                          <th scope="col">{text.sample}</th>
                          <th scope="col">{copy.exampleContribution}</th>
                          <th scope="col">{text.partyPollDocument}</th>
                          <th scope="col">{text.fieldworkEnd}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {examplePolls.map(({ poll, share, weighted }) => (
                          <tr key={poll.documentId}>
                            <th scope="row">
                              {poll.publicationUrl ? (
                                <OutboundLink
                                  className="law-link"
                                  href={poll.publicationUrl}
                                >
                                  {poll.pollster}
                                </OutboundLink>
                              ) : (
                                poll.pollster
                              )}
                              <small>
                                {poll.commissioner} ·{" "}
                                <time dateTime={poll.publishedAt}>
                                  {dates.format(new Date(poll.publishedAt))}
                                </time>
                              </small>
                            </th>
                            <td>{number.format(share)}%</td>
                            <td>{number.format(poll.sampleSize)}</td>
                            <td>{number.format(weighted)}</td>
                            <td>
                              {poll.sourcePublication
                                ? (poll.sourcePublication.depositId ??
                                  text.partyPollDirectSource)
                                : poll.documentId}
                            </td>
                            <td>
                              <time dateTime={poll.fieldworkEnd}>
                                {dates.format(new Date(poll.fieldworkEnd))}
                              </time>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <dl className="methodology-equation">
                    <div>
                      <dt>{copy.exampleNumerator}</dt>
                      <dd>{number.format(weightedTotal)}</dd>
                    </div>
                    <div>
                      <dt>{copy.exampleDenominator}</dt>
                      <dd>
                        <span aria-hidden="true">÷</span>
                        {number.format(sampleTotal)}
                      </dd>
                    </div>
                    <div>
                      <dt>{text.partyPollAverage}</dt>
                      <dd>
                        <span aria-hidden="true">≈</span>
                        {precise.format(weightedTotal / sampleTotal)}%
                      </dd>
                    </div>
                  </dl>
                  <p>{copy.examplePrecision}</p>
                  <p>{copy.exampleExplanation}</p>
                  <a
                    className="law-link justify-self-start text-xs"
                    href={nationalPollingPath}
                    download
                  >
                    {copy.downloads.national}
                  </a>
                </div>
              )}
              <p>{copy.averageLimits}</p>
              <p>
                <a className="law-link" href={`/${locale}/data-quality/`}>
                  {locale === "it"
                    ? "Qualità e trasparenza dei dati"
                    : "Data quality and transparency"}
                </a>
              </p>
              <p>{copy.unexpressedAverage}</p>
              <CoalitionEvidence
                locale={locale}
                id="coalition-average"
                result={coalitionAverage(currentPolls, latest)}
              />
              <CoalitionEvidence
                locale={locale}
                id="coalition-latest"
                result={coalitionTotals(latestPoll ? [latestPoll] : [], 1)}
              />
              <section
                id="political-orientation"
                className="methodology-detail"
              >
                <h3>{text.politicalOrientation.title}</h3>
                <p>{copy.orientation}</p>
                <p>
                  {locale === "it"
                    ? "Il quesito rileva la scelta di voto. Le fonti distinguono la classificazione ideologica, l’autodefinizione dei partiti, le alleanze e le coalizioni documentate dai sondaggisti. I quesiti diretti sulle coalizioni sono riportati separatamente nell’archivio."
                    : "The poll question records voting choices. The sources distinguish ideological classification, parties’ self-descriptions, alliances and coalitions documented by the pollsters. The archive reports direct coalition questions separately."}
                </p>
                <p>
                  <strong>{orientationRegister.methodVersion}</strong>
                  {" · "}
                  {locale === "it"
                    ? "Storico ricostruito con questa metodologia. Le decorrenze di calcolo stabiliscono quali rilevazioni possono usare una classificazione. La fonte indica quando è stata osservata o pubblicata l’evidenza. Le fasce dell’asse generale (LRGEN) sono editoriali. Le misure CHES economica (LRECON) e culturale (GAL–TAN) sono distinte."
                    : "Historical values are reconstructed using this version. Calculation dates determine which polls can use a classification. Sources give the date of observation or publication where available. General-axis (LRGEN) bands are editorial. CHES measures economic (LRECON) and cultural (GAL–TAN) positions separately."}
                </p>
                <details open>
                  <summary>
                    {locale === "it"
                      ? "Registro delle classificazioni e delle fonti"
                      : "Classification register and sources"}
                  </summary>
                  <ul className="methodology-orientation-sources">
                    {Object.entries(orientationRegister.subjects)
                      .filter(([, subject]) => subject.kind !== "coalition")
                      .map(([id, subject]) => (
                        <li id={`ballot-option-${id}`} key={id}>
                          <strong>{subject.name}</strong>
                          {" · "}
                          {subject.kind !== "joint-list"
                            ? locale === "it"
                              ? "Partito o soggetto politico"
                              : "Party or political organisation"
                            : locale === "it"
                              ? "Lista congiunta"
                              : "Joint list"}
                          <ul>
                            {subject.attributions.map((entry) => (
                              <li
                                key={entry.validity.from ?? "undated"}
                                data-orientation-area={nationalMacroarea(entry)}
                                data-orientation-status={entry.status}
                              >
                                {
                                  text.politicalOrientation[
                                    nationalMacroarea(entry)
                                  ]
                                }
                                {" · "}
                                {entry.validity.from && (
                                  <time dateTime={entry.validity.from}>
                                    {dates.format(
                                      new Date(entry.validity.from),
                                    )}
                                  </time>
                                )}
                                {entry.validity.through && (
                                  <>
                                    {" – "}
                                    <time dateTime={entry.validity.through}>
                                      {dates.format(
                                        new Date(entry.validity.through),
                                      )}
                                    </time>
                                  </>
                                )}
                                {entry.sources.map((key) => {
                                  const source =
                                    orientationRegister.sources[key];
                                  return (
                                    <span key={key}>
                                      {" · "}
                                      <OutboundLink href={source.url}>
                                        {source.title}
                                      </OutboundLink>
                                    </span>
                                  );
                                })}
                              </li>
                            ))}
                          </ul>
                        </li>
                      ))}
                  </ul>
                </details>
              </section>
            </Card>

            <Card
              id="polling-trends"
              className="methodology-section"
              aria-labelledby="methodology-trends-title"
            >
              <h2 id="methodology-trends-title">
                {copy.sections["polling-trends"]}
              </h2>
              <p>{copy.trendsIntro}</p>
              <p>{copy.trendsChanges}</p>
              <p>{copy.trendsCoverage}</p>
            </Card>

            <Card
              id="maps"
              className="methodology-section"
              aria-labelledby="methodology-maps-title"
            >
              <h2 id="methodology-maps-title">
                <Map size={19} aria-hidden="true" />
                {copy.sections.maps}
              </h2>
              <section id="map-projection" className="methodology-detail">
                <h3>{text.mapProjection}</h3>
                <p>{copy.projection}</p>
                <p>{text.mapProjectionNote}</p>
                <p>
                  {locale === "it"
                    ? "Il modello conserva le quote nazionali delle liste senza profilo mediante una distribuzione iniziale proporzionale ai voti validi. Questa ipotesi tecnica incide sulle altre stime perché il riequilibrio usa i totali di tutte le liste. Un profilo costruito con i voti di altri partiti rientra negli scenari di ricerca. Le voci aggregate di lista descrivono il gruppo come definito dai dati, senza stime per ciascuna componente."
                    : "The model preserves national targets for lists without a territorial profile using a prior proportional to valid votes. This technical assumption affects the other estimates because balancing uses every list’s target. Profiles borrowed from other parties’ votes are research scenarios. Grouped ballot categories have estimates for the group as defined in the data."}
                </p>
                <p>
                  {locale === "it"
                    ? "Nelle prove retrospettive, l’errore assoluto medio comunale di D è stato di 4,77 punti per le politiche 2018, 2,88 per le politiche 2022 e 3,22 per le europee 2024. Le tre prove usano le rispettive coorti pre-elettorali. Non sono disponibili intervalli d’incertezza comunali calibrati."
                    : "In the retrospective tests, D’s municipal mean absolute errors were 4.77 percentage points for the 2018 general election, 2.88 for the 2022 general election and 3.22 for the 2024 European election. Each test uses its own pre-election polling cohort. Calibrated municipal uncertainty intervals are unavailable."}
                </p>
                <p className="methodology-detail-links">
                  <OutboundLink
                    className="law-link"
                    href="https://github.com/ucrem/election-open/pull/29"
                  >
                    {locale === "it"
                      ? "Risultati del backtest territoriale"
                      : "Territorial backtest results"}
                  </OutboundLink>
                </p>
                <ul>
                  <li>
                    {locale === "it" ? "Home, media" : "Home, average"} ·{" "}
                    {latest} ·{" "}
                    {averageCohort
                      .map(
                        ({ pollster, documentId }) =>
                          `${pollster} (${documentId})`,
                      )
                      .join(", ")}
                  </li>
                  {latestPoll && (
                    <li>
                      {locale === "it"
                        ? "Home, ultima rilevazione"
                        : "Home, latest poll"}{" "}
                      · {latestPoll.publishedAt} · {latestPoll.pollster} (
                      {latestPoll.documentId})
                    </li>
                  )}
                  <li>
                    {locale === "it"
                      ? "Download archiviato, coorte di lista completa"
                      : "Archived download, complete-list cohort"}{" "}
                    · {municipalProjection.asOf} ·{" "}
                    {municipalProjection.polls.join(", ")} ·{" "}
                    {municipalProjection.modelVersion}
                  </li>
                </ul>
              </section>
              <section id="map-polls" className="methodology-detail">
                <h3>{text.mapObserved}</h3>
                <p>{copy.territorial}</p>
              </section>
              <section id="map-results" className="methodology-detail">
                <h3>{text.mapHistorical}</h3>
                <p>{copy.results}</p>
                <p className="methodology-detail-links">
                  <OutboundLink
                    className="law-link"
                    href={officialSources.elections}
                  >
                    {copy.officialSources.elections.title}
                  </OutboundLink>
                  <OutboundLink
                    className="law-link"
                    href={officialSources.boundaries}
                  >
                    {copy.officialSources.boundaries.title}
                  </OutboundLink>
                </p>
              </section>
            </Card>

            <Card
              id="seats"
              className="methodology-section"
              aria-labelledby="methodology-seats-title"
            >
              <h2 id="methodology-seats-title">
                <Scale size={19} aria-hidden="true" />
                {copy.sections.seats}
              </h2>
              <section id="seat-simulator" className="methodology-detail">
                <h3>{text.simulatorTitle}</h3>
                <p>{copy.seatModel}</p>
                <p className="methodology-detail-links">
                  <OutboundLink
                    className="law-link"
                    href="https://temi.camera.it/leg19DIL/temi/19_tl18_riforme_costituzionali_ed_elettorali.html"
                  >
                    {copy.parliamentSeats}
                  </OutboundLink>
                </p>
              </section>
              <section id="coalition-scenario" className="methodology-detail">
                <h3>{text.electionLaw.bonus}</h3>
                <p>{copy.coalition}</p>
                <p>{copy.coalitionRounding}</p>
                <p className="methodology-detail-links">
                  <a className="law-link" href={`/${locale}/electoral-law/`}>
                    {copy.lawGuide}
                  </a>
                  <OutboundLink className="law-link" href={electoralLawUrl}>
                    {copy.officialLaw}
                  </OutboundLink>
                </p>
              </section>
            </Card>

            <Card
              id="downloads"
              className="methodology-section"
              aria-labelledby="methodology-downloads-title"
            >
              <h2 id="methodology-downloads-title">
                <ArrowDownToLine size={19} aria-hidden="true" />
                {copy.sections.downloads}
              </h2>
              <p>{copy.downloadsIntro}</p>
              <ul className="methodology-source-list">
                {(Object.keys(downloads) as (keyof typeof downloads)[]).map(
                  (key) => (
                    <li key={key}>
                      <a href={downloads[key]} download>
                        <span>
                          <strong>{copy.downloads[key]}</strong>
                          <small>{copy.json}</small>
                        </span>
                        <ArrowDownToLine size={16} aria-hidden="true" />
                      </a>
                    </li>
                  ),
                )}
              </ul>
              <section id="demo" className="methodology-detail">
                <h3>{copy.demoTitle}</h3>
                <p>{copy.demoDescription}</p>
                <p className="methodology-detail-links">
                  <a className="law-link" href={datasetPath} download>
                    {text.downloadLabel}
                  </a>
                </p>
              </section>
            </Card>
          </div>
        </div>
      </main>
    </>
  );
}
