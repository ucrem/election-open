import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { allowIndexing, productionAlias, siteOrigin } from "./src/lib/indexing";

export default function config(phase: string): NextConfig {
  const adminEnabled =
    phase === PHASE_DEVELOPMENT_SERVER ||
    process.env.ELECTIONOPEN_ENABLE_ADMIN === "1" ||
    process.env.ELECTIONOPEN_RUNTIME === "1";

  return {
    ...(adminEnabled ? {} : { output: "export" }),
    pageExtensions: adminEnabled
      ? ["admin.tsx", "admin.ts", "tsx", "ts", "jsx", "js"]
      : ["tsx", "ts", "jsx", "js"],
    trailingSlash: true,
    images: { unoptimized: true },
    ...(adminEnabled && {
      async redirects() {
        const fromAlias = {
          has: [
            {
              type: "host" as const,
              value: productionAlias.replaceAll(".", "\\."),
            },
          ],
          permanent: true,
        };
        return [
          ...(siteOrigin.hostname === productionAlias
            ? []
            : [
                {
                  ...fromAlias,
                  source: "/",
                  destination: `${siteOrigin.origin}/it/`,
                },
                {
                  ...fromAlias,
                  source: "/:path*/",
                  destination: `${siteOrigin.origin}/:path*/`,
                },
                {
                  ...fromAlias,
                  source: "/:path*",
                  destination: `${siteOrigin.origin}/:path*`,
                },
              ]),
          { source: "/", destination: "/it/", permanent: true },
        ];
      },
      async headers() {
        const paths = allowIndexing
          ? [
              "/admin/:path*",
              "/data/v1/:path*",
              "/sondaggi/:path*",
              "/program-data/",
              "/publication/:path*",
            ]
          : ["/:path*"];
        return paths.map((source) => ({
          source,
          headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
        }));
      },
      async rewrites() {
        return {
          beforeFiles: [
            {
              source: "/data/v1/it/publication.json",
              destination: "/publication/it/",
            },
            {
              source: "/data/v1/it/national-polls.json",
              destination: "/sondaggi/correnti/",
            },
            {
              source: "/data/v1/it/national-polls-history.json",
              destination: "/sondaggi/storico/",
            },
            {
              source: "/data/v1/it/programs.json",
              destination: "/program-data/",
            },
          ],
        };
      },
    }),
  };
}
