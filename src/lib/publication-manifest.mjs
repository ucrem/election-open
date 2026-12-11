import { createHash } from "node:crypto";

export const publicationStaticAssets = [
  "boundaries-2026.json",
  "camera-2022-territorial.json",
  "municipal-projection.json",
  "municipal-projection.json.gz",
  "municipal-projection-summary.json",
  "municipal-votes-2022.json",
  "party-activity.json",
  "party-details.json",
  "party-register.json",
  "party-relationships.json",
  "poll-rectifications.json",
  "poll-source-metadata.json",
  "program-evidence.json",
  "program-parliamentary-votes.json",
  "territorial-polls.json",
];

export const publicationDocuments = [
  "national-polls.json",
  "national-polls-history.json",
  "programs.json",
];

export function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

export function publicationJson(data) {
  return JSON.stringify(data, (_key, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, value[key]]),
        )
      : value,
  );
}

export function staticPublicationBundleId(hashes) {
  return sha256(
    publicationJson(
      Object.fromEntries(
        publicationStaticAssets.map((filename) => [filename, hashes[filename]]),
      ),
    ),
  );
}

export function manifestContentsAgree(manifest, documents) {
  const content = { ...manifest };
  for (const field of [
    "publicationId",
    "generatedAt",
    "builtAt",
    "commit",
    "mode",
  ]) {
    delete content[field];
  }
  return (
    sha256(publicationJson(content)) === manifest.publicationId &&
    Object.entries(documents).every(
      ([filename, data]) =>
        sha256(publicationJson(data)) === manifest.sha256[filename],
    )
  );
}

export function publicationManifest({
  current,
  history,
  projection,
  hashes,
  generatedAt,
  commit,
  mode,
}) {
  const cutoff = current.polls.reduce(
    (last, row) => (row.publishedAt > last ? row.publishedAt : last),
    "",
  );
  const historicalCutoff = history.polls.reduce(
    (last, row) => (row.publishedAt > last ? row.publishedAt : last),
    "",
  );
  const projectionPolls = [...projection.polls].sort((a, b) => a - b);
  const inputIds = new Set(projectionPolls);
  const known = new Map(
    [...history.polls, ...current.polls].map((poll) => [poll.documentId, poll]),
  );
  const projectionInputs = [...known.values()]
    .filter((poll) => inputIds.has(poll.documentId))
    .sort((a, b) => a.documentId - b.documentId);
  if (
    !cutoff ||
    !historicalCutoff ||
    !projection.asOf ||
    projection.asOf > cutoff ||
    !projectionPolls.length ||
    projectionInputs.length !== projectionPolls.length
  ) {
    throw new Error(
      "Missing or incompatible publication cutoffs and projection inputs",
    );
  }
  const inputSha256 = sha256(publicationJson(projectionInputs));
  const dependencies = {
    national: [
      "national-polls.json",
      "national-polls-history.json",
      "poll-rectifications.json",
      "poll-source-metadata.json",
    ],
    projection: [
      "municipal-projection-summary.json",
      "municipal-projection.json",
      "municipal-projection.json.gz",
      "municipal-votes-2022.json",
      "camera-2022-territorial.json",
      "boundaries-2026.json",
    ],
    observedTerritories: ["territorial-polls.json", "boundaries-2026.json"],
    simulator: ["municipal-projection-summary.json", "national-polls.json"],
    parties: [
      "party-details.json",
      "party-register.json",
      "party-relationships.json",
    ],
    programs: [
      "programs.json",
      "program-evidence.json",
      "program-parliamentary-votes.json",
      "party-activity.json",
      "party-register.json",
    ],
  };
  if (
    Object.values(dependencies)
      .flat()
      .some((name) => !/^[a-f0-9]{64}$/.test(hashes[name] ?? ""))
  ) {
    throw new Error("Missing required publication artifact digest");
  }
  const output = {
    schemaVersion: 1,
    country: "IT",
    staticBundleId: staticPublicationBundleId(hashes),
    snapshotRetrievedOn: current.retrievedOn,
    latestPollPublishedAt: cutoff,
    historicalCutoff,
    projectionAsOf: projection.asOf,
    ...(projection.modelVersion && {
      projectionModelVersion: projection.modelVersion,
    }),
    projectionInput: { documentIds: projectionPolls, sha256: inputSha256 },
    dependencies,
    sha256: hashes,
  };
  return {
    ...output,
    publicationId: sha256(publicationJson(output)),
    generatedAt,
    builtAt: generatedAt,
    commit: commit ?? null,
    mode,
  };
}
