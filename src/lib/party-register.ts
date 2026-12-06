import { z } from "zod";
import snapshot from "../../public/data/v1/it/party-register.json";

const registerSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    country: z.literal("IT"),
    source: z.strictObject({
      url: z.literal("https://www.parlamento.it/1063"),
      section: z.literal("I"),
      retrievedOn: z.iso.date(),
      sha256: z.string().regex(/^[a-f0-9]{64}$/),
      excludedRemovals: z.number().int().nonnegative(),
    }),
    parties: z
      .array(
        z.strictObject({
          id: z.string().regex(/^it-ir-\d{2,4}$/),
          name: z.string().min(1),
          statuteUrl: z
            .url()
            .refine(
              (url) => new URL(url).origin === "https://www.parlamento.it",
            ),
          nameSourceUrl: z
            .url()
            .refine(
              (url) =>
                new URL(url).origin === "https://www.gazzettaufficiale.it",
            )
            .optional(),
        }),
      )
      .min(1),
  })
  .refine(
    (data) =>
      new Set(data.parties.map((party) => party.id)).size ===
      data.parties.length,
    {
      message: "Duplicate party registration IDs",
    },
  );

export type PartyRegister = z.infer<typeof registerSchema>;
export const partyRegister = registerSchema.parse(snapshot);
export const partyRegisterPath = "/data/v1/it/party-register.json";
