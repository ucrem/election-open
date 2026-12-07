import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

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
      async rewrites() {
        return {
          beforeFiles: [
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
