import { z } from "zod";
import demo from "../../public/data/v1/it/national-demo.json";

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const shares = z.array(z.number().min(0).max(100));
const datasetSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    kind: z.literal("synthetic"),
    country: z.string().regex(/^[A-Z]{2}$/),
    contest: slug,
    lists: z.array(slug).min(1),
    polls: z
      .array(
        z.strictObject({
          id: slug,
          source: slug,
          fieldworkEnd: z.iso.date(),
          publishedAt: z.iso.date(),
          sampleSize: z.number().int().positive(),
          shares,
        }),
      )
      .min(1),
    inputSha256: z.string().regex(/^[a-f0-9]{64}$/),
    method: z.strictObject({
      id: z.literal("sample-weighted-rolling"),
      version: z.literal(1),
      windowDays: z.number().int().positive(),
    }),
    series: z
      .array(
        z.strictObject({
          date: z.iso.date(),
          pollCount: z.number().int().positive(),
          shares,
        }),
      )
      .min(1),
  })
  .refine((dataset) => {
    const size = dataset.lists.length;
    return (
      new Set(dataset.lists).size === size &&
      dataset.polls.every((poll) => poll.shares.length === size) &&
      dataset.series.every(
        (point, index) =>
          point.shares.length === size &&
          (index === 0 || point.date > dataset.series[index - 1].date),
      )
    );
  }, "Polls and chronological snapshots must align with the lists");

export type Dataset = z.infer<typeof datasetSchema>;
export const dataset = datasetSchema.parse(demo);
export const datasetPath = "/data/v1/it/national-demo.json";

const palette = ["#59cfc4", "#a99af4", "#edbc68", "#e98794", "#78aef1"];

export const chartColors = dataset.lists.map(
  (_, index) => palette[index % palette.length],
);
