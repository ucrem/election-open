# Zero-cost deployment

The design serves an exported website and its dataset files from the Vercel CDN. Data processing runs offline and during GitHub Actions jobs. Deployment can also serve the `out/` directory on a general-purpose static host with directory index support.

## Vercel Hobby

Vercel's Hobby terms permit personal or non-commercial use. This design assumes an independently maintained non-commercial project and use within Hobby quotas. As checked on December 6, 2026, Hobby includes 100 GB of Fast Data Transfer, 10 GB of Fast Origin Transfer, and 1 million CDN requests. The fair use guidelines cover static sites and prohibit running scrapers on Vercel. ElectionOpen runs acquisition on GitHub Actions. [Terms of Service](https://vercel.com/legal/terms) · [Hobby allowances](https://vercel.com/docs/plans/hobby) · [Fair Use Guidelines](https://vercel.com/docs/limits/fair-use-guidelines)

### First deployment

1. Import the public ElectionOpen repository owned by a personal GitHub account into a Hobby project. Select its default branch as the production branch. The repository configuration runs `pnpm build` and publishes `out/`. The project uses Node.js 24 and the `pnpm-lock.yaml` dependency graph.
2. Verify the initial `*.vercel.app` deployment in both languages and both themes. Open the municipal map, download the national poll JSON, and follow the link back from the electoral law guide.
3. Configure `www.electionopen.com` in **Settings → Domains**, apply the DNS records Vercel shows, and verify HTTPS on the custom domain. The apex `electionopen.com` redirects to `www.electionopen.com`.
4. Set `ELECTIONOPEN_CANONICAL_ORIGIN=https://www.electionopen.com` and `ELECTIONOPEN_INDEXABLE=1` for the **Production** environment once the custom domain works, then redeploy. Builds without a canonical origin override use `https://election-open.vercel.app`. Previews and builds with indexing unset request `noindex`. Check the canonical and language alternates, plus `/sitemap.xml` and `/robots.txt`, after the production build. The sitemap lists the canonical Italian and English pages. The robots file advertises the sitemap once indexing is enabled.

[Git integration](https://vercel.com/docs/git) · [Build configuration](https://vercel.com/docs/builds/configure-a-build) · [Custom domains](https://vercel.com/docs/domains/working-with-domains/add-a-domain)

### Web Analytics

Enable **Analytics** for the Vercel project and enable access to system environment variables so the build receives `VERCEL_ENV`. The Italian and English site layouts include the `@vercel/analytics` component in Vercel production builds. Vercel serves the tracking script for the static export. Web Analytics page views are included in Hobby within its usage limits. [Quickstart](https://vercel.com/docs/analytics/quickstart) · [System environment variables](https://vercel.com/docs/environment-variables/system-environment-variables) · [Usage limits](https://vercel.com/docs/analytics/limits-and-pricing)

After deploying the release, visit the production site in both languages and navigate between pages. In the browser's Network tab, check that the Analytics script and page-view request succeed. Then check **Analytics → Production** in the Vercel dashboard. Wait for the first events to appear and use a browser session without a content blocker to verify a missing request. [Troubleshooting](https://vercel.com/docs/analytics/troubleshooting)

## GitHub Actions

Public repositories receive free standard GitHub-hosted runner usage. CI uses a standard Ubuntu runner and read-only repository permissions. It checks generated data, runs tests, and verifies the exported site without deployment credentials. [GitHub Actions billing](https://docs.github.com/en/actions/concepts/billing-and-usage)

The **Check the Italian polling archive** workflow runs daily at 08:23 UTC and can also be started manually from the default branch. It uses read-only repository permissions, checks candidate updates in the runner's checkout, and attaches a data quality report to the run. Review official deposits in the admin panel and use **Valida i dati e pubblica in locale** to publish reviewed data to the local Polls page through Supabase. [GitHub Actions schedule](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)

The production export serves the datasets packaged with that build. Its `/data/v1/it/publication.json` lists the build completion time, commit, snapshot retrieval day, latest source publication, projection cutoff and file hashes. After a public deployment, compare that deployment with its expected manifest using `python -m pipeline.verify_publication --origin https://www.electionopen.com --commit <deployed-commit> --manifest out/data/v1/it/publication.json`. The Vercel build uses `VERCEL_GIT_COMMIT_SHA` to identify its commit. Vercel's deployment log gives the production activation time. [Vercel Git integration](https://vercel.com/docs/git/vercel-for-github)

Run `python -m pipeline.export_reviewed_polls` with the local `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the shell to prepare a release of reviewed surveys. The export only copies approved surveys that were added to the archive. It sends eligible surveys to the current snapshot and archive-only surveys to the historical snapshot with their eligibility status. Rebuild the municipal projection with `python -m pipeline.build_municipal_projection --download`, then run `python -m pipeline.quality_it` and review the resulting snapshots before merging the release PR.

GitHub may delay scheduled runs and disables them in public repositories after 60 days of repository inactivity. Parser warnings appear in the workflow log and can be investigated with the local dry run described in the data documentation.

## Publishing pause

The Italian pause calendar at `data/it/publication-pauses.json` is an array of objects with `startsAt`, `endsAt` and the official `source`. Use ISO timestamps with the explicit UTC offset applicable on each date. Consult the current AGCOM notice for the contest and confirm the exact start and close, including any extension. The calendar is empty until a window is confirmed. During a configured window the scheduled archive check pauses and a public build emits only the Italian and English suspension notices. To prepare that build ahead of the start, set `ELECTIONOPEN_PAUSE_PUBLIC=1` for the intended build. [AGCOM rules and notices](https://www.agcom.it/competenze/media/par-condicio/sondaggi-politico-elettorali)

Before each window, schedule or perform the production switchover and check the production origin and aliases, including direct download and asset URLs from the previous build. Review older Vercel deployment URLs and publicly accessible cached artifacts according to the scope of the applicable notice. The static export keeps previous Git revisions and cannot replace a currently deployed website by itself. After voting closes, remove the manual flag, rebuild and verify the restored routes and publication manifest.
