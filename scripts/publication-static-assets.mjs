import { readFile, writeFile } from "node:fs/promises";
import {
  publicationStaticAssets,
  publicationJson,
  sha256,
} from "../src/lib/publication-manifest.mjs";

const data = new URL("../public/data/v1/it/", import.meta.url);
const target = new URL(
  "../data/it/publication-static-assets.json",
  import.meta.url,
);
const entries = await Promise.all(
  publicationStaticAssets.map(async (name) => [
    name,
    sha256(await readFile(new URL(name, data))),
  ]),
);
const assets = Object.fromEntries(entries);
if (process.argv.includes("--check")) {
  const expected = JSON.parse(await readFile(target, "utf8"));
  if (publicationJson(expected) !== publicationJson(assets)) {
    throw new Error(
      "Static data changed. Regenerate its manifest with node scripts/publication-static-assets.mjs",
    );
  }
} else {
  await writeFile(target, JSON.stringify(assets, null, 2) + "\n");
}
