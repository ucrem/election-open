import { z } from "zod";

// These sequences originated in polling records imported as Windows-1252.
// Keep valid Unicode intact, including text edited after the original import.
const legacyCharacters: Record<string, string> = {
  "Â·": "·",
  "Ã ": "à",
  "Ã¹": "ù",
  "Ã½": "ý",
  "â€“": "–",
  "â€™": "’",
};

export const pollText = z
  .string()
  .min(1)
  .transform((value) =>
    value.replace(/Â·|Ã[ ¹½]|â€[“™]/g, (match) => legacyCharacters[match]),
  );

export const pollCommissioner = pollText.transform((value) =>
  value === "IL RIFOMISTA" ? "IL RIFORMISTA" : value,
);
