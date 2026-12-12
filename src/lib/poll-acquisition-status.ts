import { z } from "zod";

const counter = z.number().int().nonnegative();
export const pollAcquisitionReportSchema = z.object({
  acquisition: z.enum(["complete", "partial"]),
  newWaves: counter.nullable(),
  alreadyPresent: counter.optional(),
  discarded: counter.optional(),
  updated: counter.optional(),
  issues: z
    .array(
      z.object({
        source: z.string(),
        stage: z.enum([
          "unreachable",
          "acquisition",
          "parsing",
          "saving",
          "coverage",
        ]),
        detail: z.string(),
      }),
    )
    .optional(),
});

export type PollAcquisitionReport = z.infer<typeof pollAcquisitionReportSchema>;
export type PollDiscoveryOutcome = {
  direct?: PollAcquisitionReport;
  deposits?: PollAcquisitionReport;
};
