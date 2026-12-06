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

Run `python -m pipeline.fetch_polls --dry-run` to check the official archive. The scheduled [national polling workflow](.github/workflows/national-polls.yml) verifies and publishes eligible updates on the public repository's default branch.

## Project documentation

- [Architecture and delivery roadmap](docs/architecture.md)
- [Data contract and methodology](docs/data.md)
- [Deployment on Vercel Hobby](docs/deployment.md)

## License

The application and pipeline are released under the [MIT License](LICENSE). The synthetic input and the resulting dataset are also available under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The adapted Italian administrative boundaries come from [Istat](https://www.istat.it/notizia/confini-delle-unita-amministrative-a-fini-statistici-al-1-gennaio-2018-2/) and are distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Party symbols have [separate credits and terms](public/party-logos/credits.txt).
