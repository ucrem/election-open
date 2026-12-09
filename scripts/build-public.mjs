import { spawnSync } from "node:child_process";
import {
  publicationManifest,
  publicationDocuments,
  publicationStaticAssets,
  sha256,
} from "../src/lib/publication-manifest.mjs";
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
import {
  previewWindows,
  pauseClock,
  publicationPaused,
} from "../src/lib/publication-policy.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = path.join(root, "out");
const data = path.join(root, "public", "data", "v1", "it");
const pauses = previewWindows(
  JSON.parse(
    await readFile(
      path.join(root, "data", "it", "publication-pauses.json"),
      "utf8",
    ),
  ),
  process.env,
);
const admin = process.env.ELECTIONOPEN_ENABLE_ADMIN === "1";

function isPaused() {
  return publicationPaused(
    pauses,
    process.env.ELECTIONOPEN_PAUSE_PUBLIC === "1",
    pauseClock(process.env),
  );
}

if (process.argv[2] === "--publication-status") {
  console.log(isPaused() ? "paused" : "active");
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
    return `<!doctype html><html lang="${locale}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title} Ã‚Â· ElectionOpen</title><main><h1>${title}</h1><p>${description}</p><a href="/${alternate}/" hreflang="${alternate}">${alternate === "en" ? "English" : "Italiano"}</a></main></html>\n`;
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
    "ElectionOpenÃ¢â‚¬â„¢s polling pages and data are temporarily unavailable.",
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

if (isPaused() && !admin) {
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
  if (!admin && isPaused()) {
    await buildPauseNotice();
  } else if (!admin) {
    const assets = [...publicationStaticAssets, ...publicationDocuments];
    const hashes = Object.fromEntries(
      await Promise.all(
        assets.map(async (asset) => [
          asset,
          sha256(await readFile(path.join(out, "data", "v1", "it", asset))),
        ]),
      ),
    );
    async function readDataset(name) {
      return JSON.parse(await readFile(path.join(data, name), "utf8"));
    }
    const [current, history, projection] = await Promise.all([
      readDataset("national-polls.json"),
      readDataset("national-polls-history.json"),
      readDataset("municipal-projection-summary.json"),
    ]);
    const manifest = publicationManifest({
      current,
      history,
      projection,
      hashes,
      generatedAt: new Date().toISOString(),
      mode: "static",
      commit: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA,
    });
    await write(
      "data/v1/it/publication.json",
      JSON.stringify(manifest, null, 2) + "\n",
    );
  }
}
