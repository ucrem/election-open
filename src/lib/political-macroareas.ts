import type { CSSProperties } from "react";
import type { Locale } from "./messages";

export const politicalMacroareaIds = [
  "left",
  "centre",
  "right",
  "unclassified",
] as const;

export type PoliticalMacroarea = (typeof politicalMacroareaIds)[number];

export const politicalMacroareas = {
  left: {
    labels: { it: "Sinistra", en: "Left" },
    color: "#ffc4cb",
    background: "#8a283d",
    backgroundEnd: "#181a20",
  },
  centre: {
    labels: { it: "Centro", en: "Centre" },
    color: "#ecddc2",
    background: "#51463b",
    backgroundEnd: "#181a20",
  },
  right: {
    labels: { it: "Destra", en: "Right" },
    color: "#b4d7ff",
    background: "#225dac",
    backgroundEnd: "#102b53",
  },
  unclassified: {
    labels: { it: "Non attribuito", en: "Unclassified" },
    color: "#b4c6d6",
    background: "#253748",
    backgroundEnd: "#181a20",
  },
} as const satisfies Record<
  PoliticalMacroarea,
  {
    labels: Record<Locale, string>;
    color: string;
    background: string;
    backgroundEnd: string;
  }
>;

export function macroareaLabel(area: PoliticalMacroarea, locale: Locale) {
  return politicalMacroareas[area].labels[locale];
}

export const macroareaPaletteStyle = Object.fromEntries(
  politicalMacroareaIds.flatMap((id) => {
    const { color, background, backgroundEnd } = politicalMacroareas[id];
    return [
      [`--macroarea-${id}-color`, color],
      [`--macroarea-${id}-background`, background],
      [`--macroarea-${id}-background-end`, backgroundEnd],
    ];
  }),
) as CSSProperties;
