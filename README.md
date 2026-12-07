# ElectionOpen

**Open data. Transparent elections.**

ElectionOpen is an independent, nonpartisan open-source election data platform. Its first country is Italy, with Italian and English interfaces and an international audience.

The initial version includes a map-led Italian election dashboard with party cards, a searchable party register and a chamber simulator. The party cards use the Italian Parliament's register and show vote shares and trends from attributed national polls where available. The map switches between a municipal projection, directly observed territorial polls and the 2022 Chamber list vote. The seat simulator starts from the same national polling inputs as the map and applies a simplified proportional scenario. The dashboard links to the national polls, methodology and downloadable data.

## Run locally

Install Node.js 24, pnpm 10.34.9, and Python 3.13.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000). Italian is available at `/` and `/it/`, and English at `/en/`.

The repository includes the generated dataset. Python is needed to regenerate or independently verify it.

```sh
python -m venv .venv
```

Activate the virtual environment with `source .venv/bin/activate` on macOS and Linux or `.\.venv\Scripts\Activate.ps1` in PowerShell, then run:

```sh
python -m pip install -r requirements.txt
python -m pipeline.build
python -m pipeline.build --check
python -m pytest -q
```

### Local database

With Docker running, create the ElectionOpen network once and start Supabase from the repository root.
On Docker Desktop, set the port binding behavior to **Localhost by default** before running the stack. [Docker Desktop networking](https://docs.docker.com/desktop/features/networking/)

```sh
docker network create -o com.docker.network.bridge.host_binding_ipv4=127.0.0.1 electionopen-local
pnpm dlx --allow-build=supabase supabase@3.5.0 start --network-id electionopen-local
pnpm dlx --allow-build=supabase supabase@3.5.0 test db --network-id electionopen-local
```

[Supabase Studio](http://127.0.0.1:54323) shows the `survey_data` schema. The local seed creates a test survey and a sample invitation. SQL migrations live in `supabase/migrations`. A survey administrator is authorized only when their Supabase user ID is on the administrator list and their session has completed two-factor authentication.

For local administration, add these values to `.env.development.local`, using the publishable key from the local Supabase CLI output.

```dotenv
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_PUBLISHABLE_KEY=your-local-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-local-service-role-key
ELECTIONOPEN_LOCAL_PASSWORD_ONLY=1
```

Create a confirmed test user in Supabase Studio under **Authentication**. Insert its Auth user ID into `survey_data.administrators`, start Next.js in development mode, and open `/admin/`. The password-only option applies to a loopback Supabase URL during local development. Server builds with `ELECTIONOPEN_ENABLE_ADMIN=1` require MFA for all administrators. The default build still exports the public site to `out/`.

Run `python -m pipeline.poll_database` with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` exported in the shell to seed the local database. The command imports the current and historical snapshots and any review files from `.local/poll-review/` on the first run. Keep the service role key in the server environment.

The local admin panel reads both snapshots and reviews through the protected Next.js API. Run `python -m pipeline.fetch_polls --review-db --pages 2` to check the official Italian archive from the terminal and save draft metadata and original PDFs in Supabase. The public site reads the versioned JSON snapshots.

In **Importazioni**, use **Cerca nuovi depositi** to fetch official PDFs or **Crea bozza da PDF** to attach a local copy. The panel groups PDFs by question type as soon as they are imported. **Standard** identifies a reference ballot, **Solo scenari** identifies conditional ballots, and **Da classificare** holds ambiguous or unreadable PDFs. **Valida PDF** records the approved PDF version and queues a job in local Supabase. `pnpm dev` starts the Python worker when a loopback Supabase connection is configured. If the dev server is already running on its own, start the worker with `pnpm polls:worker`. The worker uses the Python packages in `requirements.txt`. The panel refreshes while jobs are queued or running. Scenario-only deposits can store and archive scenarios. They stay outside the weighted averages.

Review the question, percentages and source page before using **Valida i dati e pubblica in locale**. **Correggi i dati estratti** lets you fix the draft before that step. The action checks for duplicates and writes the survey to the local Supabase archive. The local Polls page shows the archived survey on the next load and uses it in the weighted averages only if its policy is eligible. The protected **Esporta JSON** includes the extraction drafts. The public deployment reads the snapshots from its build.

## Checks and static export

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

`pnpm build` writes the complete static site to `out/`. To preview the same files locally, run `python -m http.server 4173 --bind 127.0.0.1 --directory out` and open [127.0.0.1:4173](http://127.0.0.1:4173).

Run `python -m pipeline.fetch_polls --dry-run` to check the official archive. The scheduled [national polling workflow](.github/workflows/national-polls.yml) verifies candidate updates in a temporary checkout and attaches a data quality report to the run. The admin panel handles PDF review and local publication.

## Project documentation

- [Architecture and delivery roadmap](docs/architecture.md)
- [Data contract and methodology](docs/data.md)
- [Deployment on Vercel Hobby](docs/deployment.md)

## License

The application and pipeline are released under the [MIT License](LICENSE). The synthetic input and the resulting dataset are also available under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The adapted Italian administrative boundaries come from [Istat](https://www.istat.it/notizia/confini-delle-unita-amministrative-a-fini-statistici-al-1-gennaio-2018-2/) and are distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Party symbols have [separate credits and terms](public/party-logos/credits.txt).
