# Zero-cost deployment

The Vercel deployment uses Next.js Functions for the administration area and reads published national surveys from Supabase. Geographic boundaries, historical results and the generated municipal projection are served as static assets. The optional `pnpm build` export produces `out/` for general-purpose static hosts.

## Vercel Hobby

Vercel's Hobby terms permit personal or non-commercial use. This design assumes an independently maintained non-commercial project and use within Hobby quotas. As checked on December 6, 2026, Hobby includes 100 GB of Fast Data Transfer, 10 GB of Fast Origin Transfer, and 1 million CDN requests. The fair use guidelines cover static sites and prohibit running scrapers on Vercel. ElectionOpen runs acquisition on GitHub Actions. [Terms of Service](https://vercel.com/legal/terms) · [Hobby allowances](https://vercel.com/docs/plans/hobby) · [Fair Use Guidelines](https://vercel.com/docs/limits/fair-use-guidelines)

### First deployment

1. Import the public ElectionOpen repository owned by a personal GitHub account into a Hobby project. Select its default branch as the production branch. The repository uses the Next.js framework preset, `pnpm build:runtime`, Node.js 24 and the `pnpm-lock.yaml` dependency graph. Clear any Vercel dashboard overrides that still use `pnpm build` or `out/`.
2. Verify the initial `*.vercel.app` deployment in both languages and both themes. Open the municipal map, download the national poll JSON, and follow the link back from the electoral law guide.
3. Configure `www.electionopen.com` in **Settings → Domains**, apply the DNS records Vercel shows, and verify HTTPS on the custom domain. The apex `electionopen.com` redirects to `www.electionopen.com`.
4. Set `ELECTIONOPEN_INDEXABLE=1` for **Production** once the custom domain works, then redeploy. The canonical origin defaults to `https://www.electionopen.com`. Set `ELECTIONOPEN_CANONICAL_ORIGIN` for a deliberate origin change and enable Vercel system environment variables so the build receives `VERCEL_ENV`.
5. Verify that `https://www.electionopen.com/` permanently redirects to `/it/` and that the legacy project alias `election-open.vercel.app` redirects to the equivalent path on the canonical origin. Check that the sitemap lists canonical Italian and English URLs, that `robots.txt` advertises it, and that each sitemap URL responds with a self-canonical 200. Follow the [SEO audit and release checks](seo-audit-2026-12-08.md).

### Preview and standalone builds

Vercel Preview uses the versioned public snapshots. Preview HTML and runtime responses carry `noindex, nofollow`, and the preview sitemap has no entries. Keep Vercel Deployment Protection enabled for previews and check an actual preview URL without an authenticated session. Crawl access to any publicly shared preview allows search engines to read its indexing directives.

The standalone static export retains the root HTML as a canonical duplicate of `/it/`. Configure a permanent root redirect on the static host if that host can set HTTP redirects. Publicly accessible non-production static hosts should set `X-Robots-Tag: noindex, nofollow` on all responses, including files outside the HTML documents. [Google indexing directives](https://developers.google.com/search/docs/crawling-indexing/block-indexing)

[Git integration](https://vercel.com/docs/git) · [Build configuration](https://vercel.com/docs/builds/configure-a-build) · [Custom domains](https://vercel.com/docs/domains/working-with-domains/add-a-domain)

### Production database and admin

1. Create a separate Supabase project on the free plan and connect it to the Vercel **Production** environment. The Supabase Marketplace integration supplies `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`. Keep the secret key server-side. [Supabase Marketplace integration](https://supabase.com/docs/guides/integrations/vercel-marketplace)
2. Apply the Supabase migrations to the production project without `supabase/seed.sql`, which contains local test fixtures. Run `python -m pipeline.poll_database` with `ELECTIONOPEN_ALLOW_CLOUD_DATABASE=1` and the production server credentials in the process environment. The command seeds the 65 published surveys from the release. Future admin approvals are written directly to the production database.
3. Configure Auth with email/password and TOTP and disable public sign-ups. Create the operator's Auth user and add that user's UUID to `survey_data.administrators`. Verify that the user is prompted for TOTP and that `/admin/api/sondaggi/` denies requests without a verified administrator session. [Supabase MFA](https://supabase.com/docs/guides/auth/auth-mfa)
4. Configure the GitHub `production` environment with `SUPABASE_URL` and `SUPABASE_SECRET_KEY`. Set the repository variable `ELECTIONOPEN_PRODUCTION_POLLS=1` after the database is ready. Set `ELECTIONOPEN_GITHUB_ACTIONS_TOKEN` in Vercel Production to a fine-grained token scoped to this repository with **Actions: write**. The admin panel dispatches the worker after a PDF is approved and for manual archive imports. A scheduled worker drains any pending extraction jobs. [Workflow dispatch permissions](https://docs.github.com/en/rest/actions/workflows#create-a-workflow-dispatch-event)
5. Before switching traffic, verify the production dataset count, the public polling pages, the two legacy polling download URLs and administrator access. The runtime routes read approved, archived surveys from Supabase on request. The public dataset RPC excludes review metadata and source PDFs.

### Transfer approvals from Fonti

The approved source surveys are stored in Supabase. Deploying the code and exporting the PDFs reviewed in Depositi leaves those approvals in the original database. The transfer preserves the publication, ballot, approval date and reviewer identifier. It restores the source observation if it is missing. PDF links are resolved against the target archive by series and survey date.

Run the export with the local Supabase credentials. Keep the manifest in `.local` and confirm the expected count for the release.

```sh
python -m pipeline.transfer_poll_source_approvals export .local/releases/source-approvals.json --expected-count 10
```

Apply the release migrations to production, including `20261209010000_source_approval_transfer.sql`. Switch the process environment to the production Supabase credentials and set `ELECTIONOPEN_ALLOW_CLOUD_DATABASE=1`. Run the check first. It verifies the manifest and reports which approvals already exist. Apply the transfer during publication.

```sh
python -m pipeline.transfer_poll_source_approvals check .local/releases/source-approvals.json --expected-count 10
python -m pipeline.transfer_poll_source_approvals apply .local/releases/source-approvals.json --expected-count 10
```

The transfer is transactional. Identical approvals are skipped on retry. A conflicting or revoked approval aborts the transfer and needs editorial review. The manifest contains approval metadata and should stay out of version control. After applying it, compare the public current and historical downloads and confirm the records in Fonti.

To pick up the previously missed Termometro Politico deposit n. 14476, run a source deposit check that includes 30 November 2026. A check in Depositi imports the PDF for review.

```sh
python -m pipeline.fetch_polls --review-db --sources-only --since 2026-11-30 --pages 5
```

### Web Analytics

Enable **Analytics** for the Vercel project and enable access to system environment variables so the build receives `VERCEL_ENV`. The Italian and English site layouts include the `@vercel/analytics` component in Vercel production builds. Web Analytics page views are included in Hobby within its usage limits. [Quickstart](https://vercel.com/docs/analytics/quickstart) · [System environment variables](https://vercel.com/docs/environment-variables/system-environment-variables) · [Usage limits](https://vercel.com/docs/analytics/limits-and-pricing)

After deploying the release, visit the production site in both languages and navigate between pages. In the browser's Network tab, check that the Analytics script and page-view request succeed. Then check **Analytics → Production** in the Vercel dashboard. Wait for the first events to appear and use a browser session without a content blocker to verify a missing request. [Troubleshooting](https://vercel.com/docs/analytics/troubleshooting)

### Program catalog

Apply the program catalog migration before deploying v0.3.0. With the production Supabase server credentials in the process environment and `ELECTIONOPEN_ALLOW_CLOUD_DATABASE=1`, run `python -m pipeline.program_catalog --seed`. That command checks the versioned snapshot and inserts the initial records once. Rerunning the seed preserves existing editorial revisions. The production build checks that the catalog is available.

Set `ELECTIONOPEN_PRODUCTION_PROGRAMS=1` for the **Check Italian program sources** workflow. It uses the existing GitHub `production` environment credentials and checks public source content on Tuesdays and Fridays at 07:43 UTC. The first run establishes the baseline. Subsequent changes or inaccessible sources appear under **Programmi** in the admin area. Review the original and create a draft from a signal when useful.

The monitor reads the original Schlein interview from _Il Messaggero_ because the PD republication challenges requests from GitHub runners. For +Europa it verifies the statement on the party site or looks up the same permalink in the official RSS feed. Both channels use the article title and text for the same fingerprint. If the item leaves the feed and the article remains unavailable, the monitor reports that failure. To test both sources from GitHub Actions without saving results, manually run the workflow with **Check PD and +Europa without saving results** enabled.

The Italian and English catalog and its JSON download read published revisions from Supabase in production. Static export and Vercel Preview use the versioned catalog snapshot. During local development apply the migrations, seed the same local Supabase stack and open `/admin/?sezione=programmi` to verify the workflow.

## GitHub Actions

Public repositories receive free standard GitHub-hosted runner usage. CI uses a standard Ubuntu runner and read-only repository permissions. It checks generated data, runs tests, and verifies the exported site without deployment credentials. [GitHub Actions billing](https://docs.github.com/en/actions/concepts/billing-and-usage)

The **Check the Italian polling archive** workflow runs daily at 08:23 UTC and can also be started manually from the default branch. It uses read-only repository permissions, checks candidate updates in the runner's checkout, and attaches a data quality report to the run. Review official deposits in the admin panel and use **Valida i dati e pubblica in locale** to publish reviewed data to the local Polls page through Supabase. [GitHub Actions schedule](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)

The optional static export includes `/data/v1/it/publication.json`, with the build completion time, commit, snapshot retrieval day, latest source publication, projection cutoff and file hashes. The Vercel runtime serves downloads from Supabase. Check the Vercel deployment log for the production commit. [Vercel Git integration](https://vercel.com/docs/git/vercel-for-github)

Run `python -m pipeline.export_reviewed_polls` with the local `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the shell to prepare a release of reviewed surveys. The export only copies approved surveys that were added to the archive. It sends eligible surveys to the current snapshot and archive-only surveys to the historical snapshot with their eligibility status. Rebuild the municipal projection with `python -m pipeline.build_municipal_projection --download`, then run `python -m pipeline.quality_it` and review the resulting snapshots before merging the release PR.

GitHub may delay scheduled runs and disables them in public repositories after 60 days of repository inactivity. Parser warnings appear in the workflow log and can be investigated with the local dry run described in the data documentation.

## Publishing pause

The Italian pause calendar at `data/it/publication-pauses.json` is an array of objects with `startsAt`, `endsAt` and the official `source`. Use ISO timestamps with the explicit UTC offset applicable on each date. Consult the current AGCOM notice for the contest and confirm the exact start and close, including any extension. The calendar is empty until a window is confirmed. During a configured window the scheduled archive check pauses and a public build emits only the Italian and English suspension notices. To prepare that build ahead of the start, set `ELECTIONOPEN_PAUSE_PUBLIC=1` for the intended build. [AGCOM rules and notices](https://www.agcom.it/competenze/media/par-condicio/sondaggi-politico-elettorali)

Before each window, check the deployed calendar on the production origin and aliases, including the direct download URLs. The Next.js proxy responds with the pause notice for public polling pages and downloads during the window. Review older Vercel deployment URLs and publicly accessible cached artifacts according to the scope of the applicable notice. After voting closes, verify the restored publication routes. If the emergency flag was set, remove it and redeploy.
