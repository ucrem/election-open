import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { setTimeout } from "node:timers/promises";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  publicationJson,
  publicationManifest,
  sha256,
} from "../src/lib/publication-manifest.mjs";

const root = new URL("../", import.meta.url);
const file = (name) => readFile(new URL(name, root), "utf8");
const json = async (name) => JSON.parse(await file(name));
const data = (name) => json("public/data/v1/it/" + name + ".json");
const assets = await json("data/it/publication-static-assets.json");
const [current, originalHistory, projection, programs] = await Promise.all([
  data("national-polls"),
  data("national-polls-history"),
  data("municipal-projection-summary"),
  data("programs"),
]);
const history = {
  ...originalHistory,
  polls: [
    ...new Map(
      [...originalHistory.polls, ...current.polls].map((poll) => [
        poll.documentId,
        poll,
      ]),
    ).values(),
  ],
};
const hashes = { ...assets };
const bodies = {
  "national-polls.json": current,
  "national-polls-history.json": history,
  "programs.json": programs,
};
for (const [name, body] of Object.entries(bodies))
  hashes[name] = sha256(publicationJson(body));
const make = (assetHashes) =>
  publicationManifest({
    current,
    history,
    projection,
    hashes: assetHashes,
    generatedAt: "2026-12-09T21:40:00.000Z",
    commit: null,
    mode: "active",
  });
const active = make(hashes);
const past = make({ ...hashes, "party-details.json": "1".repeat(64) });
const payload = {
  currentIds: current.polls.map((row) => row.documentId),
  currentRetrievedOn: current.retrievedOn,
  history,
  programs,
};
const sqlProxy = createServer(async (req, res) => {
  try {
    assert.equal(req.url, "/rest/v1/rpc/read_site_publication");
    let body = "";
    for await (const part of req) body += part;
    const { p_bundle_id, p_publication_id } = JSON.parse(body);
    const manifest = p_publication_id
      ? [past, active].find(
          ({ publicationId }) => publicationId === p_publication_id,
        )
      : [past, active].find(
          ({ staticBundleId }) => staticBundleId === p_bundle_id,
        );
    res
      .writeHead(200, { "Content-Type": "application/json" })
      .end(JSON.stringify(manifest ? { manifest, payload } : null));
  } catch (error) {
    console.error(error);
    res.writeHead(500).end();
  }
});
await once(sqlProxy.listen(0, "127.0.0.1"), "listening");
const portSelector = createServer();
await once(portSelector.listen(0, "127.0.0.1"), "listening");
const port = portSelector.address().port;
await new Promise((resolve) => portSelector.close(resolve));
const env = {
  ...process.env,
  ELECTIONOPEN_RUNTIME: "1",
  ELECTIONOPEN_PAUSE_PUBLIC: "0",
  SUPABASE_URL: `http://127.0.0.1:${sqlProxy.address().port}/`,
  SUPABASE_PUBLISHABLE_KEY: "fixture-publishable",
  SUPABASE_SECRET_KEY: "sb_secret_fixture",
};
delete env.VERCEL_ENV;
const child = spawn(
  process.execPath,
  [
    fileURLToPath(new URL("node_modules/next/dist/bin/next", root)),
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    String(port),
  ],
  { cwd: fileURLToPath(root), env, stdio: "inherit" },
);
const base = `http://127.0.0.1:${port}`;
const stopped = once(child, "exit");
try {
  let response;
  for (let attempt = 0; attempt < 30; attempt++) {
    response = await fetch(base + "/data/v1/it/publication.json").catch(
      () => undefined,
    );
    if (response) break;
    if (child.exitCode !== null) throw new Error("Runtime stopped");
    await setTimeout(200);
  }
  assert.equal(response?.status, 200);
  assert.equal((await response.json()).publicationId, active.publicationId);
  for (const filename of Object.keys(bodies)) {
    const currentResponse = await fetch(`${base}/data/v1/it/${filename}`);
    assert.equal(
      currentResponse.headers.get("X-ElectionOpen-Publication"),
      active.publicationId,
    );
    assert.equal(
      sha256(await currentResponse.text()),
      hashes[filename],
      filename,
    );
    const previous = await fetch(
      `${base}/publication/it/${past.publicationId}/${filename}`,
    );
    assert.equal(
      previous.headers.get("X-ElectionOpen-Publication"),
      past.publicationId,
    );
    assert.equal(
      sha256(await previous.text()),
      past.sha256[filename],
      filename,
    );
  }
  for (const [path, mode] of [
    ["/it/", "average"],
    ["/it/latest-poll/", "latest"],
  ]) {
    const home = await fetch(base + path);
    assert.equal(home.status, 200);
    const html = await home.text();
    const pageId = html.match(/data-publication-id="([a-f0-9]{64})"/)?.[1];
    assert.equal(pageId, active.publicationId, "dashboard publication ID");
    assert.ok(html.includes('data-polling-mode="' + mode + '"'), path);
    assert.ok(
      html.includes(
        'data-projection-as-of="' + active.latestPollPublishedAt + '"',
      ),
      "simulator uses the national publication cutoff",
    );
  }
  console.log(
    "Active and past bundle, V1 and historical payloads, and dashboard matched their publication IDs.",
  );
} finally {
  child.kill();
  sqlProxy.closeAllConnections();
  await new Promise((resolve) => sqlProxy.close(resolve));
  await stopped;
}
