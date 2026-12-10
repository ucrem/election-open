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
const source = current.polls.find((row) => row.documentId === 14482);
const nextDate = "2026-12-04";
const nextPoll = {
  ...source,
  documentId: 9000000,
  title: "Rilevazione sintetica CI",
  fieldworkStart: "2026-12-03",
  fieldworkEnd: "2026-12-03",
  publishedAt: nextDate,
  coalitionComposition: undefined,
  coalitionBallot: undefined,
  results: source.results.map((row) => {
    const shift =
      row.partyId === "it-ir-04" ? 3 : row.partyId === "it-ir-29" ? -3 : 0;
    return { ...row, share: row.share + shift };
  }),
};
const reviews = current.polls
  .filter(({ coalitionComposition }) => coalitionComposition)
  .map(({ documentId, publishedAt, coalitionComposition }) => ({
    documentId,
    publishedAt,
    composition: coalitionComposition,
  }));
let selectedId = active.publicationId;
const stored = new Map([
  [active.publicationId, { manifest: active, payload }],
  [past.publicationId, { manifest: past, payload }],
]);

const sqlProxy = createServer(async (req, res) => {
  try {
    req.setEncoding("utf8");
    let body = "";
    for await (const part of req) body += part;
    const input = JSON.parse(body);
    let response;
    switch (req.url) {
      case "/rest/v1/rpc/read_site_publication":
        response = stored.get(input.p_publication_id ?? selectedId) ?? null;
        if (
          !input.p_publication_id &&
          response?.manifest.staticBundleId !== input.p_bundle_id
        )
          response = null;
        break;
      case "/rest/v1/rpc/site_publication_candidate_with_coalitions":
        response = {
          polling: { current, history, additions: [nextPoll], sources: [] },
          programs,
          coalitionReviews: reviews,
        };
        break;
      case "/rest/v1/rpc/survey_administrator_access":
        response = "allowed";
        break;
      case "/rest/v1/rpc/save_coalition_list_review":
        assert.equal(input.p_document_id, nextPoll.documentId);
        assert.equal(input.p_published_at, nextPoll.publishedAt);
        reviews.push({
          documentId: input.p_document_id,
          publishedAt: input.p_published_at,
          ballotHash: input.p_ballot_hash,
          composition: {
            source: input.p_source,
            centreLeft: input.p_centre_left,
            centreRight: input.p_centre_right,
          },
        });
        response = null;
        break;
      case "/rest/v1/rpc/activate_site_publication":
        response = input.p_expected === selectedId;
        if (response) {
          selectedId = input.p_manifest.publicationId;
          stored.set(selectedId, {
            manifest: input.p_manifest,
            payload: input.p_payload,
          });
        }
        break;
      default:
        throw new Error("Unexpected RPC " + req.url);
    }
    res
      .writeHead(200, { "Content-Type": "application/json" })
      .end(JSON.stringify(response));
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
  for (const [locale, heading] of [
    ["it", "Qualità e trasparenza dei dati"],
    ["en", "Data quality and transparency"],
  ]) {
    const quality = await fetch(`${base}/${locale}/data-quality/`);
    assert.equal(quality.status, 200);
    const html = await quality.text();
    assert.ok(html.includes(`data-publication-id="${active.publicationId}"`));
    assert.ok(html.includes(heading));
    assert.ok(html.includes("/data/v1/it/poll-rectifications.json"));
  }
  const admin = async (input, status = 200) => {
    const res = await fetch(base + "/admin/api/pubblicazione/", {
      method: "POST",
      headers: { origin: base, "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    const text = await res.text();
    assert.equal(res.status, status, text);
    return JSON.parse(text);
  };
  const draft = await admin({ action: "validate" });
  assert.deepEqual(draft.active, {
    publicationId: active.publicationId,
    latestPollPublishedAt: active.latestPollPublishedAt,
  });
  const review = draft.coalitionPolls.find(
    ({ documentId }) => documentId === nextPoll.documentId,
  );
  assert.ok(review && !review.composition);
  assert.deepEqual(
    await admin(
      {
        action: "publish",
        publicationId: draft.manifest.publicationId,
        expected: draft.expected,
      },
      409,
    ),
    { status: "coalition-review-required" },
  );
  assert.equal(
    (await (await fetch(base + "/data/v1/it/publication.json")).json())
      .publicationId,
    active.publicationId,
  );
  await admin(
    {
      action: "review-coalition",
      documentId: review.documentId,
      publishedAt: review.publishedAt,
      ballotHash: "0".repeat(64),
      composition: source.coalitionComposition,
    },
    409,
  );
  await admin({
    action: "review-coalition",
    documentId: review.documentId,
    publishedAt: review.publishedAt,
    ballotHash: review.ballotHash,
    composition: source.coalitionComposition,
  });
  const reviewed = await admin({ action: "validate" });
  assert.ok(reviewed.coalitionPolls.every((poll) => poll.composition));
  assert.notEqual(
    reviewed.manifest.publicationId,
    draft.manifest.publicationId,
  );
  assert.equal(reviewed.manifest.staticBundleId, active.staticBundleId);
  const published = await admin({
    action: "publish",
    publicationId: reviewed.manifest.publicationId,
    expected: reviewed.expected,
  });
  assert.equal(published.latestPollPublishedAt, nextDate);
  const updated = await fetch(base + "/data/v1/it/national-polls.json");
  assert.equal(
    updated.headers.get("x-electionopen-publication"),
    reviewed.manifest.publicationId,
  );
  const poll = (await updated.json()).polls.find(
    ({ documentId }) => documentId === nextPoll.documentId,
  );
  assert.deepEqual(poll.coalitionComposition, source.coalitionComposition);
  for (const path of ["/it/", "/it/latest-poll/"]) {
    const html = await (await fetch(base + path)).text();
    assert.ok(
      html.includes(
        'data-publication-id="' + reviewed.manifest.publicationId + '"',
      ),
      path,
    );
    assert.ok(html.includes('data-projection-as-of="' + nextDate + '"'), path);
    assert.match(html, /class="coalition-summary"[\s\S]*?<dl>/);
    const law = html.match(
      /<p class="law-bonus-status"[^>]*>([^<]+)<\/p>/,
    )?.[1];
    assert.equal(law, "Soglia di voto raggiunta nello scenario", path);
  }
  const pollsPage = await (await fetch(base + "/it/polls/")).text();
  assert.ok(pollsPage.includes('dateTime="' + nextDate + '"'));
  assert.ok(pollsPage.includes(nextPoll.title));
  console.log(
    "Verified immutable publications and a new reviewed poll in both dashboard views and the polls page without a restart.",
  );
} finally {
  child.kill();
  sqlProxy.closeAllConnections();
  await new Promise((resolve) => sqlProxy.close(resolve));
  await stopped;
}
