import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdir,
  readFile,
  readdir,
  rm,
  lstat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = path.join(root, "out");
const data = path.join(root, "public", "data", "v1", "it");
const pauses = JSON.parse(
  await readFile(
    path.join(root, "data", "it", "publication-pauses.json"),
    "utf8",
  ),
);
const admin = process.env.ELECTIONOPEN_ENABLE_ADMIN === "1";

for (const { startsAt, endsAt, source } of pauses) {
  const timestamp =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/;
  if (
    !timestamp.test(startsAt) ||
    !timestamp.test(endsAt) ||
    !(Date.parse(startsAt) < Date.parse(endsAt)) ||
    new URL(source).protocol !== "https:"
  ) {
    throw new Error(
      "Publication pauses require an ordered timestamp range with explicit offsets and an official HTTPS source",
    );
  }
}

function publicationPaused(now = Date.now()) {
  return (
    process.env.ELECTIONOPEN_PAUSE_PUBLIC === "1" ||
    pauses.some(
      ({ startsAt, endsAt }) =>
        Date.parse(startsAt) <= now && now < Date.parse(endsAt),
    )
  );
}

if (process.argv[2] === "--publication-status") {
  console.log(publicationPaused() ? "paused" : "active");
  process.exit(0);
}

async function write(relative, text) {
  const destination = path.join(out, relative);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, text);
}

async function verifyPausedOutput() {
  const files = (await readdir(out, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path
        .relative(out, path.join(entry.parentPath, entry.name))
        .replaceAll(path.sep, "/"),
    )
    .sort();
  const expected = [
    "404.html",
    "en/index.html",
    "index.html",
    "it/index.html",
    "robots.txt",
  ];
  if (JSON.stringify(files) !== JSON.stringify(expected)) {
    throw new Error(
      "Paused publication contains unexpected files or is missing notice pages",
    );
  }
}

if (process.argv[2] === "--assert-paused-output") {
  await verifyPausedOutput();
  process.exit(0);
}

async function buildPauseNotice() {
  const existing = await lstat(out).catch((error) => {
    if (error.code !== "ENOENT") throw error;
  });
  if (existing && (!existing.isDirectory() || existing.isSymbolicLink())) {
    throw new Error("Refusing to replace an unexpected export path");
  }
  await rm(out, { recursive: true, force: true });
  function notice(locale, title, description, alternate) {
    return `<!doctype html><html lang="${locale}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title} · ElectionOpen</title><main><h1>${title}</h1><p>${description}</p><a href="/${alternate}/" hreflang="${alternate}">${alternate === "en" ? "English" : "Italiano"}</a></main></html>\n`;
  }
  const italian = notice(
    "it",
    "Pubblicazione dei sondaggi sospesa",
    "Le pagine e i dati demoscopici di ElectionOpen sono temporaneamente sospesi.",
    "en",
  );
  const english = notice(
    "en",
    "Poll publication paused",
    "ElectionOpen’s polling pages and data are temporarily unavailable.",
    "it",
  );
  await Promise.all([
    write("index.html", italian),
    write("it/index.html", italian),
    write("en/index.html", english),
    write("404.html", italian),
    write("robots.txt", "User-agent: *\nDisallow: /\n"),
  ]);
  await verifyPausedOutput();
}

if (publicationPaused() && !admin) {
  await buildPauseNotice();
} else {
  const result = spawnSync(
    process.execPath,
    [
      path.join(root, "node_modules", "next", "dist", "bin", "next"),
      "build",
      ...process.argv.slice(2),
    ],
    {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, ELECTIONOPEN_BUILD_STATIC: "1" },
    },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
  if (!admin && publicationPaused()) {
    await buildPauseNotice();
  } else if (!admin) {
    const assets = [
      "national-polls.json",
      "national-polls-history.json",
      "municipal-projection.json",
      "municipal-projection.json.gz",
      "municipal-projection-summary.json",
    ];
    const hashes = await Promise.all(
      assets.map(async (asset) => [
        asset,
        createHash("sha256")
          .update(await readFile(path.join(out, "data", "v1", "it", asset)))
          .digest("hex"),
      ]),
    );
    const national = JSON.parse(
      await readFile(path.join(data, assets[0]), "utf8"),
    );
    const projection = JSON.parse(
      await readFile(
        path.join(data, "municipal-projection-summary.json"),
        "utf8",
      ),
    );
    await write(
      "data/v1/it/publication.json",
      JSON.stringify(
        {
          schemaVersion: 1,
          country: "IT",
          builtAt: new Date().toISOString(),
          commit:
            process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? null,
          snapshotRetrievedOn: national.retrievedOn,
          latestPollPublishedAt: national.polls
            .map((poll) => poll.publishedAt)
            .sort()
            .at(-1),
          projectionAsOf: projection.asOf,
          sha256: Object.fromEntries(hashes),
        },
        null,
        2,
      ) + "\n",
    );
  }
}
