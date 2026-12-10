import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import {
  manifestContentsAgree,
  publicationDocuments,
  publicationJson,
  publicationManifest,
  sha256,
} from "../src/lib/publication-manifest.mjs";

const [baselineDirectory, candidateDirectory] = process.argv.slice(2);
if (!baselineDirectory || !candidateDirectory)
  throw new Error(
    "Provide the recorded publication and generated candidate folders",
  );
const read = (directory, file) => readFile(join(directory, file));
const previous = JSON.parse(await read(baselineDirectory, "publication.json"));
const live = {};
for (const [file, digest] of Object.entries(previous.sha256)) {
  const bytes = await read(baselineDirectory, file);
  assert.equal(sha256(bytes), digest, file);
  live[file] = bytes;
}
const names = [
  "municipal-projection.json",
  "municipal-projection.json.gz",
  "municipal-projection-summary.json",
];
const updated = Object.fromEntries(
  await Promise.all(
    names.map(async (name) => [name, await read(candidateDirectory, name)]),
  ),
);
const projection = JSON.parse(updated[names[2]]);
const previousProjection = JSON.parse(live[names[2]]);
const settings = JSON.parse(
  await readFile(
    new URL("../data/it/territorial-hybrid-model.json", import.meta.url),
  ),
);
assert.equal(projection.modelVersion, settings.version);
for (const key of [
  "asOf",
  "polls",
  "groups",
  "targets",
  "ballotsSha256",
  "geographySha256",
])
  assert.deepEqual(projection[key], previousProjection[key], key);
assert.deepEqual(gunzipSync(updated[names[1]]), updated[names[0]]);
const hashes = { ...previous.sha256 };
for (const name of names) {
  hashes[name] = sha256(updated[name]);
  assert.notEqual(hashes[name], previous.sha256[name], name);
}
const [current, history, programs] = publicationDocuments.map((file) =>
  JSON.parse(live[file]),
);
const manifest = publicationManifest({
  current,
  history,
  projection,
  hashes,
  generatedAt: previous.generatedAt,
  commit: execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim(),
  mode: "candidate",
});
assert.notEqual(manifest.staticBundleId, previous.staticBundleId);
assert.deepEqual(manifest.projectionInput, previous.projectionInput);
const documents = {
  "national-polls.json": current,
  "national-polls-history.json": history,
  "programs.json": programs,
};
assert.ok(manifestContentsAgree(manifest, documents));
const candidate = {
  modelVersion: settings.version,
  previousPublicationId: previous.publicationId,
  previousStaticBundleId: previous.staticBundleId,
  manifest,
};
await writeFile(
  join(candidateDirectory, "publication.json"),
  publicationJson(manifest),
);
await writeFile(
  join(candidateDirectory, "comparison-manifest.json"),
  JSON.stringify(candidate, null, 2) + "\n",
);
console.log({
  publicationId: manifest.publicationId,
  staticBundleId: manifest.staticBundleId,
  modelVersion: settings.version,
});
