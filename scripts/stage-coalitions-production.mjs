import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  manifestContentsAgree, publicationJson, publicationManifest,
  sha256, staticPublicationBundleId,
} from "../src/lib/publication-manifest.mjs";

const previousBundle = "12a1bf66931cd0829cf51a0372244855f09ce066dc854d438d013cd9a3255eee";
const previousId = "a22a51e0eb10b9d0f6ac59de3a7a520a3fb3610132cf564b7068171b2be3b206";
const revision = "a1c2938d4c8f572e447fd21b6a0bca5a9ce474c5";
const target = new URL(process.env.SUPABASE_URL);
const key = process.env.SUPABASE_SECRET_KEY;
assert.equal(target.origin, "https://pjosktselgkzgqdnhabp.supabase.co");
assert.ok(key);

async function rpc(name, args) {
  const response = await fetch(new URL("/rest/v1/rpc/" + name, target), {
    method: "POST",
    headers: {
      apikey: key,
      ...(!key.startsWith("sb_secret_") && { Authorization: "Bearer " + key }),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(name + " failed with HTTP " + response.status);
  return response.json();
}

function read(bundle) {
  return rpc("read_site_publication", { p_bundle_id: bundle, p_publication_id: null });
}

function restore(payload) {
  const byId = new Map(payload.history.polls.map((poll) => [poll.documentId, poll]));
  assert.equal(byId.size, payload.history.polls.length);
  assert.equal(new Set(payload.currentIds).size, payload.currentIds.length);
  const current = {
    ...payload.history,
    retrievedOn: payload.currentRetrievedOn,
    polls: payload.currentIds.map((id) => {
      const row = byId.get(id);
      assert.ok(row);
      return row;
    }),
  };
  return {
    "national-polls.json": current,
    "national-polls-history.json": payload.history,
    "programs.json": payload.programs,
  };
}

const baseline = await read(previousBundle);
assert.equal(baseline?.manifest.publicationId, previousId);
assert.ok(manifestContentsAgree(baseline.manifest, restore(baseline.payload)));

const { coalitionReviews } = await rpc("site_publication_candidate_with_coalitions", {});
const reviewKey = (poll) => JSON.stringify([poll.documentId, poll.publishedAt]);
const reviews = new Map(coalitionReviews.map((row) => [reviewKey(row), row]));
assert.equal(reviews.size, coalitionReviews.length);
assert.equal(reviews.size, 8);
const normalize = (label) => label.normalize("NFKD").toUpperCase().replace(/[^A-Z0-9]/g, "");
const compositions = new Map();
const history = {
  ...baseline.payload.history,
  polls: baseline.payload.history.polls.map((poll) => {
    assert.equal(poll.coalitionComposition, undefined);
    const review = reviews.get(reviewKey(poll));
    if (!review) return poll;
    const { composition, ballotHash } = review;
    assert.equal(new URL(composition.source).protocol, "https:");
    assert.ok(composition.centreLeft.length && composition.centreRight.length);
    const available = new Set(poll.results.map(({ label }) => normalize(label)));
    const assigned = [...composition.centreLeft, ...composition.centreRight].map(normalize);
    assert.equal(available.size, poll.results.length);
    assert.equal(new Set(assigned).size, assigned.length);
    assert.ok(assigned.every((label) => label && available.has(label)));
    if (ballotHash) {
      assert.equal(ballotHash, sha256(publicationJson({
        fieldworkEnd: poll.fieldworkEnd,
        results: poll.results,
      })));
    }
    const ballot = { ...poll, coalitionComposition: composition };
    compositions.set(poll.documentId, ballot);
    return ballot;
  }),
};
assert.deepEqual([...compositions.keys()].sort((a, b) => a - b),
  [-10, -9, -8, -7, 14464, 14477, 14480, 14482]);
const payload = { ...baseline.payload, history };
const documents = restore(payload);
function voteShares(poll) {
  const scores = new Map(poll.results.map(({ label, share }) => [normalize(label), share]));
  const total = [...scores.values()].reduce((sum, score) => sum + score, 0);
  return ["centreLeft", "centreRight"].map((side) =>
    100 * poll.coalitionComposition[side].reduce((sum, label) => sum + scores.get(normalize(label)), 0) / total,
  );
}
const selected = [-10, -9, -8, -7, 14480, 14482].map((id) => {
  assert.ok(payload.currentIds.includes(id));
  return compositions.get(id);
});
const sample = selected.reduce((total, poll) => total + poll.sampleSize, 0);
const weights = selected.map((poll) => voteShares(poll).map((share) => share * poll.sampleSize));
assert.deepEqual([0, 1].map((col) =>
  (weights.reduce((sum, row) => sum + row[col], 0) / sample).toFixed(1)), ["44.4", "43.1"]);
assert.deepEqual(voteShares(compositions.get(-7)).map((value) => value.toFixed(1)), ["43.1", "44.6"]);

const files = "public/data/v1/it/";
const json = async (path) => JSON.parse(await readFile(path, "utf8"));
const staticHashes = await json("data/it/publication-static-assets.json");
assert.deepEqual(Object.keys(staticHashes).filter((name) =>
  staticHashes[name] !== baseline.manifest.sha256[name]), ["municipal-votes-2022.json"]);
for (const [name, hash] of Object.entries(staticHashes)) {
  assert.equal(sha256(await readFile(files + name)), hash);
}
const candidate = publicationManifest({
  current: documents["national-polls.json"],
  history,
  projection: await json(files + "municipal-projection-summary.json"),
  hashes: {
    ...staticHashes,
    ...Object.fromEntries(Object.entries(documents).map(([name, value]) => [name, sha256(publicationJson(value))])),
  },
  generatedAt: new Date().toISOString(),
  commit: revision,
  mode: "candidate",
});
const newBundle = staticPublicationBundleId(staticHashes);
assert.notEqual(newBundle, previousBundle);
assert.equal(candidate.staticBundleId, newBundle);
assert.equal(candidate.latestPollPublishedAt, baseline.manifest.latestPollPublishedAt);
assert.equal(candidate.historicalCutoff, baseline.manifest.historicalCutoff);
assert.equal(candidate.sha256["programs.json"], baseline.manifest.sha256["programs.json"]);
assert.ok(manifestContentsAgree(candidate, documents));
const existing = await read(newBundle);
if (!existing) {
  assert.equal((await read(previousBundle))?.manifest.publicationId, previousId);
  assert.equal(await rpc("activate_site_publication", {
    p_expected: null,
    p_manifest: candidate,
    p_payload: payload,
  }), true);
}
const staged = await read(newBundle);
assert.equal(staged?.manifest.publicationId, candidate.publicationId);
assert.equal(publicationJson(staged.payload), publicationJson(payload));
assert.ok(manifestContentsAgree(staged.manifest, restore(staged.payload)));
assert.equal((await read(previousBundle))?.manifest.publicationId, previousId);
assert.equal(await rpc("site_publication_ready", { p_bundle_id: newBundle }), true);
console.log("Prepared publication " + candidate.publicationId);
console.log("New production bundle " + newBundle);
console.log("Eight verified survey compositions, six current institutes, last EMG 8 December, previous pointer preserved.");
