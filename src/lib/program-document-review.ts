import ledger from "../../data/it/program-document-reviews.json";
import type { ProgramRecord } from "./program-catalog";
import type { PublicProgramRecord } from "./program-document-status";
import { publicationJson, sha256 } from "./publication-manifest.mjs";

type EvidenceLedger = Record<
  string,
  NonNullable<PublicProgramRecord["documentReview"]> & { recordSha256: string }
>;

export function publicProgramReview(
  record: ProgramRecord,
  evidence: EvidenceLedger = ledger as EvidenceLedger,
): PublicProgramRecord["documentReview"] {
  const match = evidence[record.id];
  if (!match || match.recordSha256 !== sha256(publicationJson(record)))
    return { status: "in-review" };
  return { status: match.status, date: match.date };
}
