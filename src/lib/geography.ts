import boundaries from "../../public/data/v1/it/boundaries-2026.json";

export const geography = boundaries;
export type Territory = (typeof geography.provinces)[number];
export type MapLevel = "regions" | "provinces";
export const geographySource =
  "https://www.istat.it/notizia/confini-delle-unita-amministrative-a-fini-statistici-al-1-gennaio-2018-2/";
