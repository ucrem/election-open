export const publicationStaticAssets: readonly string[];
export const publicationDocuments: readonly [
  "national-polls.json",
  "national-polls-history.json",
  "programs.json",
];
export function sha256(bytes: string | Uint8Array): string;
export function publicationJson(data: unknown): string;
export function staticPublicationBundleId(
  hashes: Record<string, string>,
): string;
export function manifestContentsAgree(
  manifest: ReturnType<typeof publicationManifest>,
  documents: Record<string, unknown>,
): boolean;
export function publicationManifest(args: {
  current: {
    retrievedOn: string;
    polls: { publishedAt: string; documentId: number }[];
  };
  history: { polls: { publishedAt: string; documentId: number }[] };
  projection: { asOf: string; polls: number[]; modelVersion?: string };
  hashes: Record<string, string>;
  generatedAt: string;
  commit: string | null | undefined;
  mode: "active" | "candidate" | "static" | "preview" | "legacy";
}): {
  schemaVersion: number;
  country: string;
  publicationId: string;
  staticBundleId: string;
  generatedAt: string;
  builtAt: string;
  commit: string | null;
  mode: "active" | "candidate" | "static" | "preview" | "legacy";
  snapshotRetrievedOn: string;
  latestPollPublishedAt: string;
  historicalCutoff: string;
  projectionAsOf: string;
  projectionModelVersion?: string;
  projectionInput: { documentIds: number[]; sha256: string };
  dependencies: Record<string, string[]>;
  sha256: Record<string, string>;
};
