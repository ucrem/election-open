# Architecture

ElectionOpen is global by design and starts with Italy. Country and contest identifiers in versioned datasets are independent of the interface locale. Text lives in a locale dictionary. Vote-share trends and their chart take dataset inputs, while election rules belong to a future country-and-contest-specific layer.

## Build and runtime

1. The Python pipeline reads version-controlled inputs, validates poll records, and computes an aggregate with NumPy.
2. The pipeline emits a versioned JSON snapshot. CI recomputes it and checks the committed bytes.
3. Next.js validates the published shape with Zod at build time and uses App Router Static Export to pre-render HTML. The static export also includes the JSON download and locally bundled fonts.
4. React handles territorial selection, vote edits, chamber selection, and the polling date range in the browser. The map uses self-hosted geometry extracted from Istat. The ECharts module loads when the polling chart renders. An HTML table provides the same trend values.

The initial app uses Tailwind CSS, Lucide icons, and a repository-owned Card following the shadcn/ui composition pattern. Node.js is used for development and builds. GitHub Actions handles CI and offline data processing.

## Delivery order

| Phase                     | Deliverable                                                                                                   | Acceptance                                                                                                                                                                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Foundation                | Bilingual map-led dashboard, synthetic polls, reproducible aggregate, methodology, and illustrative simulator | Static export serves every route and the downloadable snapshot on a general-purpose static web server.                                                                                                                                           |
| Italian data              | Poll and historical-result source adapters for Italy                                                          | Verify acquisition terms and redistribution rights per source. Preserve polling dates, population, methodology, license, and stable source references. Reconcile results against official totals before publication.                             |
| Forecasts                 | Calibrated probability model and backtests                                                                    | Publish assumptions, parameters, uncertainty, data cutoffs, and out-of-sample results alongside each forecast. Use SciPy when a model requires it.                                                                                               |
| Parliamentary projections | Contest-specific rules and seat allocation for Italy                                                          | Version thresholds, electoral boundaries, chambers, coalitions, and seat rules. Test allocation against known outcomes.                                                                                                                          |
| Geography                 | Source-backed geographic results and data download                                                            | Join redistributable boundaries to source-backed results using stable geographic IDs. Evaluate self-hosted TopoJSON and MapLibre with PMTiles when interaction and size warrant it. Indicate where geographic polling estimates are unavailable. |
| Additional countries      | Country and contest configurations, additional datasets and translations                                      | Reuse the published dataset contracts and verify each country’s source and rule assumptions independently.                                                                                                                                       |
