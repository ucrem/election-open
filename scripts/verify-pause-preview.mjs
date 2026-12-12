import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const window = {
  startsAt: "2027-03-27T00:00:00+01:00",
  endsAt: "2027-04-11T23:00:00+02:00",
  source:
    "https://www.agcom.it/competenze/media/par-condicio/sondaggi-politico-elettorali",
};
const next = fileURLToPath(import.meta.resolve("next/dist/bin/next"));
const paths = [
  "/it/",
  "/en/",
  "/it/latest-poll/",
  "/en/latest-poll/",
  "/it/data-quality/",
  "/en/data-quality/",
  "/it/polls/",
  "/en/parties/",
  "/it/methodology/",
  "/it/programs/",
  "/program-data/",
  "/data/v1/it/programs.json",
  "/data/v1/it/national-polls.json",
  "/data/v1/it/national-polls-history.json",
  "/sondaggi/correnti/",
  "/sondaggi/storico/",
  "/publication/it/",
  "/data/v1/it/publication.json",
  "/data/v1/it/municipal-projection.json.gz",
  "/data/v1/it/municipal-votes-2022.json",
  "/data/v1/it/territorial-polls.json",
  "/data/v1/it/poll-rectifications.json",
  "/data/v1/it/poll-source-metadata.json",
  "/sitemap.xml",
];

async function portForPreview() {
  const net = createServer().listen(0, "127.0.0.1");
  await once(net, "listening");
  const { port } = net.address();
  await new Promise((resolve) => net.close(resolve));
  return port;
}

async function start(clock, mode = "open") {
  const paused = mode !== "open";
  const construction = mode === "construction";
  const port = await portForPreview();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(
    process.execPath,
    [next, "start", "--hostname", "127.0.0.1", "--port", String(port)],
    {
      env: {
        ...process.env,
        VERCEL_ENV: construction ? "production" : "preview",
        ELECTIONOPEN_RUNTIME: "1",
        ELECTIONOPEN_PAUSE_PUBLIC: mode === "emergency" ? "1" : "0",
        ELECTIONOPEN_PREVIEW_PAUSE_CLOCK: clock,
        ELECTIONOPEN_PREVIEW_PAUSE_WINDOW: JSON.stringify(window),
      },
      stdio: "inherit",
    },
  );
  const done = once(child, "exit");
  try {
    let ready = false;
    for (let i = 0; i < 80 && !ready; i += 1) {
      if (child.exitCode !== null) throw new Error("Preview stopped");
      ready = await fetch(`${base}/robots.txt`, {
        signal: AbortSignal.timeout(1000),
      }).then(
        (response) => response.ok,
        () => false,
      );
      if (!ready) await setTimeout(200);
    }
    assert.ok(ready, "Preview did not start");
    for (const path of paths) {
      const probe = await fetch(base + path, { redirect: "follow" });
      assert.equal(probe.status, paused ? 503 : 200, path);
      if (paused) {
        assert.match(probe.headers.get("cache-control"), /no-store/);
        assert.match(
          await probe.text(),
          construction
            ? path.startsWith("/en/")
              ? /<h1>Site under construction<\/h1>/
              : /<h1>Sito in costruzione<\/h1>/
            : /Pubblicazione dei sondaggi sospesa|Poll publication paused/,
        );
      } else {
        await probe.arrayBuffer();
      }
    }
    const archived = await fetch(
      `${base}/publication/it/${"0".repeat(64)}/national-polls.json`,
    );
    assert.equal(archived.status, paused ? 503 : 404);
    assert.match(archived.headers.get("cache-control"), /no-store/);
    await archived.arrayBuffer();
    const root = await fetch(base + "/", { redirect: "follow" });
    assert.equal(root.status, paused ? 503 : 200);
    await root.arrayBuffer();
    const flight = await fetch(base + "/it/polls/?_rsc=audit", {
      headers: { RSC: "1" },
    });
    assert.equal(flight.status, paused ? 503 : 200);
    if (paused) assert.match(flight.headers.get("content-type"), /text\/html/);
    await flight.arrayBuffer();
    if (construction) {
      const admin = await fetch(base + "/admin/");
      assert.equal(admin.status, 200);
      assert.doesNotMatch(await admin.text(), /<h1>Sito in costruzione<\/h1>/);
    }
  } finally {
    child.kill();
    await done;
  }
}

await start("2027-03-26T23:59:59+01:00");
await start(window.startsAt, "scheduled");
await start(window.endsAt);
await start(window.endsAt, "emergency");
await start(window.endsAt, "construction");
console.log(
  "Routes, aliases, downloads and RSC passed in review, pause and production maintenance modes.",
);
