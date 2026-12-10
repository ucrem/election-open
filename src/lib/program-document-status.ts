import type { Locale } from "./messages";
import type { ProgramRecord } from "./program-catalog";

export const programDocumentStatuses = [
  "verified",
  "partial",
  "in-review",
  "unavailable",
] as const;

export type ProgramDocumentStatus = (typeof programDocumentStatuses)[number];

export type PublicProgramRecord = ProgramRecord & {
  documentReview: { status: ProgramDocumentStatus; date?: string };
};

export const programDocumentStatusCopy = {
  it: {
    heading: "Verifica documentale",
    verified: "Verificato e corretto",
    partial: "Parzialmente verificato",
    "in-review": "In revisione",
    unavailable: "Non verificabile con le fonti disponibili",
  },
  en: {
    heading: "Documentary review",
    verified: "Verified and corrected",
    partial: "Partially verified",
    "in-review": "Under review",
    unavailable: "Cannot be verified with available sources",
  },
} satisfies Record<Locale, Record<ProgramDocumentStatus | "heading", string>>;
