import type { MunicipalVotes, ProjectionFit } from "./projection-fit";
import { electoralLists } from "./electoral-lists";
import type { Messages } from "./messages";
import { partyProfiles } from "./party-profiles";

type HistoricalResult = { id: string | null; name: string; share: number };
type ProjectedResult = {
  id: string | null;
  share: number | null;
  shares: (number | null)[];
  unattributedShare: number;
};

type AreaResults = {
  projected?: ProjectedResult;
  historical?: HistoricalResult;
};

export type MunicipalArea = AreaResults & {
  id: number;
  name: string;
  path: string;
  center: [number, number];
  provinceId: number;
};

export type MunicipalMapData = {
  width: number;
  height: number;
  modelVersion: string;
  ballotsSha256: string;
  geographySha256: string;
  municipalities: MunicipalArea[];
};

export type MunicipalProjection = {
  asOf: string;
  baselineDate: string;
  baselineCatalog: string;
  ballotsSha256: string;
  geographySha256: string;
  modelVersion: string;
  unattributedGroups: string[];
  groups: string[];
  polls: number[];
  targets: number[];
  fit?: ProjectionFit;
  municipalityCount: number;
  projectedMunicipalityCount: number;
  regions: Partial<Record<number, AreaResults>>;
  provinces: Partial<Record<number, AreaResults>>;
};

export const municipalVotesPath = "/data/v1/it/municipal-votes-2022.json";

export async function readMunicipalVotes(): Promise<MunicipalVotes> {
  const response = await fetch(municipalVotesPath);
  if (!response.ok) throw new Error("Missing municipal vote counts");
  return response.json();
}

export const municipalMapPath = "/data/v1/it/municipal-projection.json";

export async function readMunicipalMap(): Promise<MunicipalMapData> {
  if (typeof DecompressionStream !== "undefined") {
    const response = await fetch(`${municipalMapPath}.gz`).catch(
      () => undefined,
    );
    if (response?.ok && response.body) {
      try {
        const content = response.body.pipeThrough(
          new DecompressionStream("gzip"),
        );
        return await new Response(content).json();
      } catch {
        // The plain JSON remains usable on static hosts that transform the asset.
      }
    }
  }
  const response = await fetch(municipalMapPath);
  if (!response.ok) throw new Error("Missing municipal projection");
  return response.json();
}

export function projectionLabel(id: string, text: Messages) {
  const labels: Record<string, string> = {
    "centre-lists": text.projectionCentreLists,
    "it-ir-47": "+Europa",
    other: text.projectionOther,
  };
  return (
    partyProfiles[id]?.name ?? electoralLists[id]?.name ?? labels[id] ?? id
  );
}
