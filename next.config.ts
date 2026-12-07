import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function config(phase: string): NextConfig {
  const adminEnabled =
    phase === PHASE_DEVELOPMENT_SERVER ||
    process.env.ELECTIONOPEN_ENABLE_ADMIN === "1";

  return {
    ...(adminEnabled ? {} : { output: "export" }),
    pageExtensions: adminEnabled
      ? ["admin.tsx", "admin.ts", "tsx", "ts", "jsx", "js"]
      : ["tsx", "ts", "jsx", "js"],
    trailingSlash: true,
    images: { unoptimized: true },
  };
}
