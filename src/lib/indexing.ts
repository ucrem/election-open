export const defaultSiteOrigin = "https://www.electionopen.com";
export const productionAlias = "election-open.vercel.app";

export const siteOrigin = new URL(
  process.env.ELECTIONOPEN_CANONICAL_ORIGIN || defaultSiteOrigin,
);

export const allowIndexing =
  process.env.NODE_ENV === "production" &&
  process.env.ELECTIONOPEN_INDEXABLE === "1" &&
  (process.env.VERCEL_ENV === "production" ||
    (!process.env.VERCEL_ENV && process.env.VERCEL !== "1"));
