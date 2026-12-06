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

## GitHub Actions

Public repositories receive free standard GitHub-hosted runner usage. CI uses a standard Ubuntu runner and read-only repository permissions. It checks generated data, runs tests, and verifies the exported site without deployment credentials. [GitHub Actions billing](https://docs.github.com/en/actions/concepts/billing-and-usage)

The **Refresh Italian national polls** workflow runs daily at 08:23 UTC and can also be started manually from the default branch. It writes a commit to that branch only after the release checks pass and new reports have changed the snapshot. The workflow uses the repository's `GITHUB_TOKEN` with `contents: write`. The default branch's rules must permit the data commit. A successful data commit is then available to the connected Vercel project's Git integration. Confirm the first scheduled data commit produces a production deployment in the Vercel project. [GitHub Actions schedule](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) · [GitHub token behaviour](https://docs.github.com/en/actions/concepts/security/github_token)

When a run finds no new eligible reports, the current deployment continues serving the published snapshot. GitHub may delay scheduled runs and disables them in public repositories after 60 days of repository inactivity. Parser warnings appear in the workflow log and can be investigated with the local dry run described in the data documentation.
