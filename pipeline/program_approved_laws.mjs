import { writeFile } from "node:fs/promises";

const source = "https://osservatorio-legislazione.camera.it/esplora/leggi/";
const governmentStart = "2022-10-22";
// The final Camera vote for A.C. 2957 took place after midnight on 6 August.
// https://www.camera.it/leg19/126?idDocumento=2957&leg=19
const finalApprovalDates = new Map([
  [1920260159, "2026-08-06"],
  [1920260228, "2026-11-04"],
]);
// The Gazette and its parliamentary record cover laws awaiting the Camera index.
const gazetteSupplements = [
  // https://www.gazzettaufficiale.it/do/atto/vediLavoriPreparatori?atto.codiceRedazionale=26G00246&atto.dataPubblicazioneGazzetta=2026-12-09
  {
    id: 1920260228,
    date: "2026-11-04",
    publishedOn: "2026-12-09",
    number: "228/2026",
    title: "Misure di consolidamento e sviluppo del settore agricolo.",
  },
];
const romeDate = new Intl.DateTimeFormat("sv-SE", {
  dateStyle: "short",
  timeZone: "Europe/Rome",
});

const response = await fetch(source, { signal: AbortSignal.timeout(20_000) });
if (!response.ok)
  throw new Error(`Camera law index returned HTTP ${response.status}`);

// The public list contains its full dataset in the page payload, before UI pagination.
const html = await response.text();
const payload = [
  ...html.matchAll(/<script[^>]*>self\.__next_f\.push\((.*?)\)<\/script>/gs),
]
  .map(([, chunk]) => JSON.parse(chunk)[1])
  .find(
    (chunk) => typeof chunk === "string" && chunk.includes('"approvalDate"'),
  );
const table = payload?.match(
  /"items":(\[\{.*?\}\]),"initialHomeCategory"/s,
)?.[1];
if (!table) throw new Error("Camera law index payload not found");

const items = JSON.parse(table);
const announcedCount = Number(html.match(/>\s*(\d+) leggi trovate\./)?.[1]);
if (!items.length || items.length !== announcedCount) {
  throw new Error(`Expected ${announcedCount} laws, received ${items.length}`);
}

const today = romeDate.format(new Date());
const laws = [];
const ids = new Set();
for (const item of items) {
  const { id, lawNumber, lawYear, approvalDate, lawType } = item;
  const reference = item.title.match(/^\$([a-f0-9]+)$/);
  let title = item.title;
  if (reference) {
    const raw = payload.match(
      new RegExp(`(?:^|\\n)${reference[1]}:T([a-f0-9]+),`, "u"),
    );
    if (!raw) throw new Error(`Missing official title for law ${id}`);
    const start = raw.index + raw[0].length;
    title = Buffer.from(payload.slice(start))
      .subarray(0, parseInt(raw[1], 16))
      .toString();
  }
  title = title.split('" Testo del D-L', 1)[0].trim().replace(/^"|"$/g, "");
  const date =
    finalApprovalDates.get(id) ?? romeDate.format(new Date(approvalDate));
  if (
    !Number.isInteger(id) ||
    ids.has(id) ||
    !/^\d+$/.test(lawNumber) ||
    !title
  ) {
    throw new Error(`Invalid or duplicate law ${id}`);
  }
  ids.add(id);
  if (date < governmentStart || date > today) continue;

  const conversion = title.match(
    /decreto-legge \d{1,2} \p{L}+ (\d{4}), n\. ?(\d+)/iu,
  );
  laws.push({
    id,
    date,
    number: `${lawNumber}/${lawYear}`,
    title,
    ...(lawType === "Legge costituzionale" && { constitutional: true }),
    ...(conversion &&
      lawType === "Legge di conversione" && {
        decree: `${conversion[2]}/${conversion[1]}`,
      }),
  });
}
for (const { publishedOn, ...law } of gazetteSupplements) {
  if (!ids.has(law.id) && law.date >= governmentStart && publishedOn <= today)
    laws.push(law);
}
if (!laws.length)
  throw new Error("No approved laws found in the government term");

laws.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
await writeFile(
  new URL("../data/it/program-approved-laws.json", import.meta.url),
  `${JSON.stringify({ source, governmentStart, laws }, null, 2)}\n`,
);
console.log(
  `Indexed ${laws.length} approved and published laws through ${laws[0].date}.`,
);
