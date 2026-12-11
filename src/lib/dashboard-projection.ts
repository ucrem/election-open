import projectionGroups from "../../data/it/projection-groups.json";
import baseline from "../../public/data/v1/it/municipal-votes-2022.json";
import { ballotOptionId, normalizeLabel } from "./electoral-lists";
import { geography } from "./geography";
import { municipalProjection } from "./municipal-projection";
import type { MunicipalProjection } from "./municipal-projection-client";
import type { Survey } from "./party-polling";
import {
  fittedMunicipalVotes,
  projectedResult,
  projectionSeedVote,
  type ProjectionFit,
} from "./projection-fit";

const { groups, municipalities } = baseline;
if (
  baseline.modelVersion !== municipalProjection.modelVersion ||
  baseline.unattributedGroups.join() !==
    municipalProjection.unattributedGroups.join()
) {
  throw new Error(
    "The projection baseline was generated with a different model",
  );
}
const centre = "centre-lists";
const other = "other";
const groupIndexes = new Map(groups.map((group, index) => [group, index]));
const centreAliases = projectionGroups[centre].map(({ label, validFrom }) => ({
  label: normalizeLabel(label),
  validFrom,
}));

const regionByProvince = new Map(
  geography.provinces.map(({ id, regionId }) => [id, regionId]),
);
// Istat municipality identifiers use the historical province code. The baseline
// geometries carry the current province (COD_UTS) used by the site.
const provinceByMunicipality = new Map(
  baseline.areas.map(([id, province]) => [id, province] as const),
);

function groupFor(row: Survey["results"][number], fieldworkEnd: string) {
  const id = ballotOptionId(row, fieldworkEnd);
  if (id && groupIndexes.has(id)) return id;
  const label = normalizeLabel(row.label);
  if (
    id === "it-ir-51" ||
    id === "it-ir-52" ||
    (label.includes("AZIONE") && label.includes("CENTRO")) ||
    label.includes("ITALIAVIVA") ||
    centreAliases.some(
      (entry) => entry.label === label && entry.validFrom <= fieldworkEnd,
    )
  ) {
    return centre;
  }
  return other;
}

function projectionTargets(polls: readonly Survey[]) {
  const weighted = groups.map(() => 0);
  let sample = 0;
  for (const poll of polls) {
    const total = poll.results.reduce((sum, row) => sum + row.share, 0);
    for (const row of poll.results) {
      const index = groupIndexes.get(groupFor(row, poll.fieldworkEnd))!;
      weighted[index] += (row.share / total) * poll.sampleSize;
    }
    sample += poll.sampleSize;
  }
  return weighted.map((weight) => weight / sample);
}

function fitNationalTotals(targets: number[], rows: number[][]): ProjectionFit {
  const turnout = rows.reduce((sum, row) => sum + row[0], 0);
  const desired = targets.map((target) => target * turnout);
  const meanValidVotes = turnout / rows.length;
  const factors = targets.map((target, index) =>
    target > 0
      ? desired[index] /
        rows.reduce(
          (sum, row) =>
            sum + projectionSeedVote(row, index, target, meanValidVotes),
          0,
        )
      : 0,
  );
  const fit = { targets, factors, meanValidVotes };
  for (let iteration = 0; iteration < 500; iteration += 1) {
    const totals = groups.map(() => 0);
    for (const row of rows) {
      fittedMunicipalVotes(row, fit).forEach((vote, index) => {
        totals[index] += vote;
      });
    }
    if (
      totals.every((total, index) => Math.abs(total - desired[index]) < 0.01)
    ) {
      return fit;
    }
    desired.forEach((value, index) => {
      if (value) factors[index] *= value / totals[index];
    });
  }
  throw new Error(
    "The territorial projection did not match the selected national polling totals",
  );
}

export function dashboardProjection(
  polls: readonly Survey[],
  asOf: string,
): MunicipalProjection {
  const targets = projectionTargets(polls);
  const fit = fitNationalTotals(targets, Object.values(municipalities));
  const provinceTotals = new Map<number, number[]>();
  const regionTotals = new Map<number, number[]>();
  function add(totals: Map<number, number[]>, id: number, votes: number[]) {
    const current = totals.get(id) ?? groups.map(() => 0);
    votes.forEach((vote, index) => {
      current[index] += vote;
    });
    totals.set(id, current);
  }
  for (const [id, row] of Object.entries(municipalities)) {
    const province = provinceByMunicipality.get(Number(id));
    const region =
      province === undefined ? undefined : regionByProvince.get(province);
    if (province === undefined || region === undefined) {
      throw new Error(
        "A municipality in the baseline is missing from the current boundaries",
      );
    }
    const votes = fittedMunicipalVotes(row, fit);
    add(provinceTotals, province, votes);
    add(regionTotals, region, votes);
  }
  const combine = (
    level: "regions" | "provinces",
    totals: Map<number, number[]>,
  ) =>
    Object.fromEntries(
      [...totals].map(([id, votes]) => [
        id,
        {
          historical: municipalProjection[level][id]?.historical,
          projected: projectedResult(
            groups,
            votes,
            baseline.unattributedGroups,
          ),
        },
      ]),
    );
  return {
    ...municipalProjection,
    asOf,
    groups,
    polls: polls.map(({ documentId }) => documentId).sort((a, b) => a - b),
    targets: targets.map((target) => target * 100),
    fit,
    regions: combine("regions", regionTotals),
    provinces: combine("provinces", provinceTotals),
  };
}
