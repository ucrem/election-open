import type { Locale } from "./messages";

export const methodologySections = [
  "sources",
  "polling-average",
  "polling-trends",
  "maps",
  "seats",
  "downloads",
] as const;

type MethodologySection =
  | (typeof methodologySections)[number]
  | "map-projection"
  | "map-polls"
  | "map-results"
  | "seat-simulator"
  | "coalition-scenario"
  | "demo";

export function methodologyHref(locale: Locale, section?: MethodologySection) {
  return `/${locale}/methodology/${section ? `#${section}` : ""}`;
}
