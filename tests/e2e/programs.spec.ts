import { expect, test } from "@playwright/test";
import type { ProgramCatalog } from "../../src/lib/program-catalog";

test("coalition proposals identify positions, evidence and the outcome", async ({
  page,
}) => {
  await page.goto("/it/programs/?view=coalition&topic=security");
  await page
    .getByRole("button", { name: /Cannabis, mercato regolato/ })
    .click();
  const dialog = page.getByRole("dialog");
  const proposals = dialog.getByRole("region", { name: "Chi propone cosa" });
  await expect(proposals.getByText("+Europa · Riccardo Magi")).toBeVisible();
  await expect(
    proposals.getByRole("link", { name: /proposta di Riccardo Magi/ }),
  ).toHaveAttribute("target", "_blank");
  await expect(
    dialog.getByRole("region", { name: "Stato del confronto" }),
  ).toContainText("rinviata a capigruppo e leader");

  await page.goto(
    "/en/programs/?view=coalition&topic=tax&record=centrodestra-manovra-exit-tax",
  );
  await expect(dialog.getByRole("heading", { level: 2 })).toHaveText(
    "Budget talks, exit tax threshold and exemptions",
  );
  await expect(
    dialog.getByRole("region", { name: "Who proposes what" }),
  ).toContainText("€5 million");
  await expect(
    dialog.getByRole("region", { name: "Where the talks stand" }),
  ).toContainText("2027 budget bill");
});

test("Il Centro lists the roles and sources of its announced participants in both languages", async ({
  page,
}) => {
  const record = "il-centro-integrazione-europea-ucraina";
  await page.goto(`/it/programs/?view=coalition&record=${record}`);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { level: 2 })).toHaveText(
    "Il Centro, progetto di lista e promotori",
  );
  const roles = dialog.getByRole("region", { name: "Chi propone cosa" });
  await expect(roles.getByText("Azione · Carlo Calenda")).toBeVisible();
  await expect(
    roles.getByText("Spazio Pubblico · Pina Picierno"),
  ).toBeVisible();
  await expect(
    roles.getByText("Europeisti.eu · Piercamillo Falasca", { exact: true }),
  ).toBeVisible();
  await expect(
    roles
      .locator("dl > div")
      .filter({ hasText: "Spazio Pubblico · Pina Picierno" })
      .getByRole("link", { name: /intervista a Pina Picierno/i }),
  ).toHaveAttribute("target", "_blank");
  await expect(
    roles
      .locator("dl > div")
      .filter({ hasText: "Europeisti.eu · Piercamillo Falasca" })
      .getByRole("link", { name: /intervista a Piercamillo Falasca/i }),
  ).toHaveAttribute("target", "_blank");
  await expect(
    dialog.getByRole("region", { name: "Stato del confronto" }),
  ).toContainText("restano in definizione");

  await page.goto(`/en/programs/?view=coalition&record=${record}`);
  await expect(dialog.getByRole("heading", { level: 2 })).toHaveText(
    "Il Centro, proposed list and its promoters",
  );
  await expect(
    dialog.getByRole("region", { name: "Where the talks stand" }),
  ).toContainText("still being determined");
});

test("the bilingual catalog links to evidence, comparisons and the archive", async ({
  page,
}) => {
  await page.goto("/it/programs/");
  await expect(
    page.getByRole("heading", { name: "Programmi elettorali" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Scarica il catalogo" }),
  ).toHaveAttribute("href", "/data/v1/it/programs.json");
  await expect(
    page.getByRole("heading", { name: "Proposte dei partiti" }),
  ).toBeVisible();
  const catalog: ProgramCatalog = await (
    await page.request.get("/data/v1/it/programs.json")
  ).json();
  const register: { parties: { id: string }[] } = await (
    await page.request.get("/data/v1/it/party-register.json")
  ).json();
  const { evidence }: { evidence: Record<string, { url: string }> } = await (
    await page.request.get("/data/v1/it/party-activity.json")
  ).json();
  const activeRegisteredParties = register.parties.filter(
    ({ id }) => id in evidence,
  );
  const registeredCards = page.locator(
    '.program-party[id^="program-subject-it-ir-"]',
  );
  await expect(registeredCards).toHaveCount(activeRegisteredParties.length);
  await expect(
    registeredCards.filter({
      has: page.getByText("Nessuna proposta verificata nel catalogo.", {
        exact: true,
      }),
    }),
  ).toHaveCount(0);
  await expect(registeredCards.locator("img")).toHaveCount(
    activeRegisteredParties.length,
  );
  const partyRecords = catalog.records.filter(({ scope }) => scope === "party");
  expect(
    partyRecords.filter(
      ({ partyIds, actor }) =>
        !((partyIds.length === 1 ? partyIds[0] : actor) in evidence),
    ),
  ).toEqual([]);
  await expect(
    page.getByRole("button").and(page.locator('[aria-haspopup="dialog"]')),
  ).toHaveCount(partyRecords.length);
  await expect(page.locator("#program-subject-it-ir-39")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Archivio dei partiti", exact: true }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(1);
  const left = page.getByRole("region", { name: "Sinistra", exact: true });
  const centre = page.getByRole("region", { name: "Centro", exact: true });
  const right = page.getByRole("region", { name: "Destra", exact: true });
  await expect(
    left.getByRole("heading", { name: "Partito Democratico", exact: true }),
  ).toBeVisible();
  await expect(centre.locator(".program-party").first()).toBeVisible();
  await expect(
    right.getByRole("heading", { level: 4 }).first(),
  ).toHaveAccessibleName("Fratelli d’Italia");
  await expect(
    right.getByRole("button", { name: /Preferenze per i candidati/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Pensione a 64 anni/ }),
  ).toBeVisible();
  for (const topic of [
    "Istruzione e ricerca",
    "Economia e fisco",
    "Trasporti",
    "Infrastrutture",
  ]) {
    await expect(
      page.getByRole("button", { name: topic, exact: true }),
    ).toBeVisible();
  }
  await page
    .getByRole("button", { name: "Infrastrutture", exact: true })
    .click();
  const localProposal = page.getByRole("button", {
    name: /Piste ciclabili praticabili anche d’inverno/,
  });
  await localProposal.click();
  const localDialog = page.getByRole("dialog", {
    name: "Piste ciclabili praticabili anche d’inverno",
  });
  await expect(localDialog.getByText("Proposta territoriale")).toBeVisible();
  await expect(localDialog.getByText(/un milione di euro/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(localDialog).toBeHidden();
  await page.getByRole("button", { name: "Sanità", exact: true }).click();
  await expect(
    right.getByRole("button", {
      name: /Accesso a Medicina negli atenei non statali/,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Pensione a 64 anni/ }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Tutti i temi", exact: true }).click();
  await page.getByText("Filtri", { exact: true }).click();
  await page.getByLabel("Stato", { exact: true }).selectOption("announced");
  await expect(
    left.getByRole("button", {
      name: /Opposizione alle riduzioni di organico/,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: /Rifinanziamento del fondo per genitori separati/,
    }),
  ).toBeVisible();
  await expect(
    right.getByRole("button", { name: /Accesso a Medicina/ }),
  ).toHaveCount(0);
  await page.getByLabel("Stato", { exact: true }).selectOption("");
  await page.getByText("Filtri", { exact: true }).click();
  const proposal = left.getByRole("button", {
    name: /Rafforzare la sanità pubblica/,
  });
  await proposal.press("Enter");
  const dialog = page.getByRole("dialog", {
    name: "Rafforzare la sanità pubblica",
  });
  await expect(
    dialog.getByText(/cure domiciliari e servizi di prossimità/),
  ).toBeVisible();
  await expect(dialog.getByRole("link").first()).toBeHidden();
  await dialog.getByText("Fonti originali", { exact: true }).click();
  await expect(
    dialog.getByRole("link", { name: /intervista alla segretaria/ }),
  ).toHaveAttribute("target", "_blank");
  await expect(page).toHaveURL(/record=pd-sanita-pubblica/);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(proposal).toBeFocused();
  await expect(page).not.toHaveURL(/record=/);

  await page
    .getByRole("button", { name: "Confronta i partiti", exact: true })
    .click();
  await expect(
    page.getByLabel("Partito A").locator('option[value="it-ir-39"]'),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Lavoro e pensioni", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Proposte presentate insieme" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Energia e ambiente", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Comunità energetiche" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/topic=energy/);
  await page
    .getByRole("button", { name: "Aggiungi un partito", exact: true })
    .click();
  await expect(page.getByLabel("Partito C", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Coalizioni", exact: true }).click();
  const centreLeft = page.locator('[data-coalition="centrosinistra"]');
  const centreRight = page.locator('[data-coalition="centrodestra"]');
  await expect(
    centreLeft.getByRole("heading", { name: "Centrosinistra", exact: true }),
  ).toBeVisible();
  await expect(
    centreRight.getByRole("heading", { name: "Centrodestra", exact: true }),
  ).toBeVisible();
  await centreLeft
    .getByRole("button", { name: /Tavoli per il programma comune/ })
    .click();
  const coalitionDialog = page.getByRole("dialog", {
    name: "Tavoli per il programma comune",
  });
  await expect(
    coalitionDialog.getByText("Partito Democratico", { exact: true }),
  ).toBeVisible();
  await coalitionDialog.getByText("Fonti originali", { exact: true }).click();
  await expect(coalitionDialog.getByRole("link").first()).toHaveAttribute(
    "target",
    "_blank",
  );
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Infrastrutture", exact: true })
    .click();
  await expect(
    centreRight.getByRole("button", {
      name: /collegare porti, ferrovie e imprese/,
    }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Governo", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Attuazione del programma di Governo" }),
  ).toBeVisible();
  await expect(
    page.getByText("Atti e dati di approfondimento", { exact: true }),
  ).toHaveCount(0);
  await page.goto("/it/programs/?view=government&record=gov-liste-attesa");
  const measure = page.getByRole("dialog", {
    name: "Liste d’attesa",
    exact: true,
  });
  await expect(
    measure.getByText(/due milioni di prenotazioni in più/),
  ).toBeVisible();
  await measure.getByText("Cronologia e fonti", { exact: true }).click();
  await expect(measure.getByRole("link", { name: /AGENAS/ })).toHaveAttribute(
    "target",
    "_blank",
  );
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Archivio 2022", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Politiche del 25 settembre 2022" }),
  ).toBeVisible();
  await page.goto("/it/programs/?view=archive&record=it-2022-list-32");
  await expect(
    page.getByText(/Il file Word del deposito non è accessibile/),
  ).toBeVisible();
  await expect(
    page.locator('a[href="https://pclavoratori.it/7286-2/"]'),
  ).toHaveCount(1);

  await page.goto(
    "/en/programs/?party=it-ir-29&topic=work&record=pd-salario-minimo",
  );
  await expect(
    page.getByRole("heading", { name: "Election programs" }),
  ).toBeVisible();
  const englishDialog = page.getByRole("dialog", { name: /minimum wage/i });
  await expect(englishDialog.getByText(/a legal floor for pay/)).toBeVisible();
  await englishDialog.getByRole("button", { name: "Close details" }).click();
  await expect(
    page.getByRole("heading", { name: "Fratelli d’Italia" }),
  ).toBeVisible();
});

test("votes distinguish the group breakdown, overall result and executive acts", async ({
  page,
}) => {
  await page.goto(
    "/it/programs/?view=government&record=gov-impegno-decreti-sicurezza",
  );
  const commitment = page.getByRole("dialog");
  await commitment.getByRole("button", { name: /Vedi votazioni/ }).click();
  await expect(commitment).toHaveCount(0);
  await expect(page).toHaveURL(/view=votes&vote=decreto-sicurezza-2025/);
  await expect(
    page.getByRole("button", { name: "Votazioni", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");

  const breakdown = page.getByRole("table", {
    name: /Voti per gruppo · Camera/,
  });
  await expect(
    breakdown.getByRole("row", { name: /^FDI / }).getByRole("cell").first(),
  ).toHaveText("86");
  await expect(
    page.getByRole("table", { name: /Voti per gruppo · Senato/ }),
  ).toBeVisible();
  await expect(
    page.getByText(/Voto di fiducia sull’articolo unico/),
  ).toBeVisible();
  await expect(
    page
      .locator(".program-vote-totals")
      .last()
      .getByText("179", { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator(".program-vote-totals")
      .first()
      .getByText("255", { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator(".program-vote-totals")
      .first()
      .getByText("254", { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator(".program-vote-totals")
      .first()
      .getByText("128", { exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Tutti i provvedimenti" }).click();
  const executive = page.getByRole("region", {
    name: "Atti adottati senza voto parlamentare",
  });
  await expect(
    executive.getByRole("heading", { name: "Decreto flussi 2026–2028" }),
  ).toBeVisible();
  await expect(
    executive.getByRole("link", { name: "Leggi l’atto in Gazzetta Ufficiale" }),
  ).toBeVisible();
  await expect(executive.getByRole("table")).toHaveCount(0);

  const search = page.getByRole("searchbox", {
    name: "Cerca per titolo o numero",
  });
  const measure = page.getByRole("combobox", { name: "Provvedimento" });
  await search.fill("A.C. 2355");
  await expect(measure.locator("option")).toHaveCount(2);
  await measure.selectOption("decreto-sicurezza-2025");
  await expect(breakdown).toBeVisible();

  await search.fill("D.L. 177/2026");
  await measure.selectOption("legge-1920260221");
  await expect(
    page.getByText("Approvazione definitiva · 25 nov 2026"),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Apri la scheda della Camera" }),
  ).toHaveAttribute("href", /id=1920260221$/);
  await expect(breakdown).toBeVisible();

  await search.fill("D.L. 170/2026");
  await measure.selectOption("legge-1920260219");
  const senateVote = page.locator(".program-vote-result").filter({
    has: page.getByRole("heading", { name: "Senato", exact: true }),
  });
  await expect(senateVote.getByText("128", { exact: true })).toBeVisible();
  await expect(
    senateVote.getByRole("table", { name: /Voti per gruppo/ }),
  ).toBeVisible();
  await senateVote.getByText("Voti per parlamentare", { exact: true }).click();
  await expect(
    senateVote.getByRole("heading", { name: "Favorevoli (80)" }),
  ).toBeVisible();
  await expect(
    senateVote.getByRole("heading", { name: "Contrari (46)" }),
  ).toBeVisible();
  await expect(
    senateVote.getByRole("heading", { name: "Astenuti (1)" }),
  ).toBeVisible();

  await search.fill("nessuna legge con questo titolo");
  await expect(measure).toBeDisabled();
  await expect(page.getByRole("status")).toHaveText(
    "Nessun provvedimento corrisponde alla ricerca.",
  );
});

test("the electoral law keeps its three confidence votes on separate articles", async ({
  page,
}) => {
  await page.goto("/it/programs/?view=votes&vote=legge-1920260180");

  for (const [article, count] of [
    [1, 226],
    [2, 227],
    [3, 228],
  ]) {
    const vote = page.locator(".program-vote-result").filter({
      hasText: `Voto di fiducia sull’articolo ${article}`,
    });
    await expect(vote).toHaveCount(1);
    await vote.getByText("Voti per parlamentare", { exact: true }).click();
    await expect(
      vote.getByRole("heading", { name: `Favorevoli (${count})` }),
    ).toBeVisible();
    await expect(
      vote.getByRole("heading", { name: "Astenuti (3)" }),
    ).toBeVisible();
  }
});

test("the recovered votes show committee records and official Senate attendance", async ({
  page,
}) => {
  await page.goto("/it/programs/?view=votes&vote=legge-1920260159");
  await expect(
    page.getByText("Approvazione definitiva · 6 ago 2026"),
  ).toBeVisible();
  await expect(
    page.getByRole("table", { name: /Voti per gruppo · Camera · A.C. 2957/ }),
  ).toBeVisible();
  await expect(page.getByText(/Voto finale per alzata di mano/)).toBeVisible();

  await page
    .getByRole("combobox", { name: "Provvedimento" })
    .selectOption("legge-1920250011");
  await expect(page.getByText(/Voto finale in commissione/)).toBeVisible();
  const senate = page.locator(".program-vote-result").filter({
    has: page.getByRole("heading", { name: "Senato", exact: true }),
  });
  await expect(senate.getByText("146", { exact: true })).toBeVisible();
  await expect(
    senate.getByRole("table", { name: /Voti per gruppo · Senato/ }),
  ).toBeVisible();

  await page
    .getByRole("combobox", { name: "Provvedimento" })
    .selectOption("legge-1920240079");
  const camera = page.locator(".program-vote-result").filter({
    has: page.getByRole("heading", { name: "Camera", exact: true }),
  });
  await camera
    .getByText("Voti per parlamentare · nominativi parziali", { exact: true })
    .click();
  await expect(camera.getByText("Nominativi non riportati")).toBeVisible();
  await expect(
    camera.getByRole("heading", { name: "Favorevoli (20)" }),
  ).toBeVisible();
  await expect(
    camera.getByRole("heading", { name: "Astenuti (2)" }),
  ).toBeVisible();
  await expect(camera.getByText("Nominativi non riportati")).toBeVisible();

  await page
    .getByRole("combobox", { name: "Provvedimento" })
    .selectOption("legge-1920230006");
  await expect(
    senate.getByText(/A\.S\. 345 · Voto di fiducia sull’articolo unico/),
  ).toBeVisible();
  await expect(senate.getByText("Approvato", { exact: true })).toBeVisible();
  await expect(senate.locator('[data-vote="for"] dd')).toHaveText("105");
  await expect(senate.getByRole("row", { name: /FdI.*59/ })).toBeVisible();

  await page
    .getByRole("combobox", { name: "Provvedimento" })
    .selectOption("legge-1920250144");
  await expect(senate.getByText(/^A\.S\. 957 · Voto finale/)).toBeVisible();
  await expect(senate.locator('[data-vote="for"] dd')).toHaveText("78");
  await expect(senate.getByRole("table")).toBeVisible();

  await page
    .getByRole("combobox", { name: "Provvedimento" })
    .selectOption("legge-1920230141");
  await expect(
    senate.getByText(/A\.S\. 541.*Per alzata di mano/),
  ).toBeVisible();
  await expect(senate.locator("[data-vote]")).toHaveCount(0);
});

test("archived party proposals stay out of programs, even on old links", async ({
  page,
}) => {
  const record = "dieci-volte-meglio-bilinguismo-2018";
  await page.goto(`/it/programs/?view=party&record=${record}`);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("#program-subject-it-ir-50")).toHaveCount(0);
  await page.goto(`/en/programs/?view=party&record=${record}`);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/en/programs/?party=it-ir-45");
  await expect(
    page.getByRole("heading", { name: "Party proposals" }),
  ).toBeVisible();
  await expect(page.locator("#program-subject-it-ir-45")).toHaveCount(0);
});

test("government program filters commitments and preserves the evidence link", async ({
  page,
}) => {
  await page.goto("/it/programs/?view=government");
  const results = page.getByRole("region", {
    name: "Attuazione del programma di Governo",
  });
  await expect(
    results.getByRole("link", { name: "Accordo quadro 2022" }),
  ).toBeVisible();
  await expect(
    results.getByRole("link", { name: "Dichiarazioni programmatiche" }),
  ).toBeVisible();

  const chapter = results.getByRole("combobox", {
    name: "Capitolo del programma",
  });
  const progress = results.getByRole("combobox", {
    name: "Stato",
    exact: true,
  });
  const delivered = results.getByRole("region", {
    name: "Attuato",
    exact: true,
  });
  const temporary = delivered.getByRole("region", {
    name: "Con misure a termine",
    exact: true,
  });
  const otherDelivered = delivered.getByRole("region", {
    name: "Altri impegni attuati",
    exact: true,
  });
  const ongoing = results.getByRole("region", {
    name: "In corso",
    exact: true,
  });
  const noAction = results.getByRole("region", {
    name: "Non attuato",
    exact: true,
  });
  await expect(
    otherDelivered.getByRole("button", { name: /Aumentare l’assegno unico/ }),
  ).toBeVisible();
  await expect(
    delivered.getByRole("button", { name: /Promuovere le radici culturali/ }),
  ).toBeVisible();
  await expect(
    ongoing.getByRole("button", { name: /Abolire i microtributi/ }),
  ).toBeVisible();
  await expect(
    noAction.getByRole("button", { name: /Introdurre il conto unico fiscale/ }),
  ).toBeVisible();
  await expect(
    ongoing.getByRole("button", { name: /allineare alla media UE il limite/ }),
  ).toBeVisible();
  await expect(
    delivered.getByRole("button", { name: /Introdurre borse universitarie/ }),
  ).toBeVisible();
  await expect(
    temporary.getByRole("button", { name: /Sostenere i genitori separati/ }),
  ).toBeVisible();
  await expect(
    ongoing.getByRole("button", { name: /allineare i massimali de minimis/ }),
  ).toBeVisible();
  await expect(
    ongoing.getByRole("button", {
      name: /Attivare forme di uscita flessibile.*Con misure a termine/,
    }),
  ).toBeVisible();
  await expect(results.locator(".program-government-card")).toHaveCount(157);
  await delivered
    .getByRole("button", {
      name: /Rafforzare le garanzie nei rapporti con la PA/,
    })
    .click();
  const safeguards = page.getByRole("dialog", {
    name: "Rafforzare le garanzie nei rapporti con la PA",
  });
  await expect(safeguards.getByText("Attuato", { exact: true })).toBeVisible();
  await expect(
    safeguards.getByText(/riduce da dodici a sei mesi/),
  ).toBeVisible();
  await expect(
    safeguards.getByRole("heading", { name: "Cosa manca" }),
  ).toHaveCount(0);
  await expect(
    safeguards.getByRole("heading", { name: "Scadenze e proroghe" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");

  const lanePositions = await Promise.all(
    [delivered, ongoing, noAction].map((lane) => lane.boundingBox()),
  );
  const isMobile = (page.viewportSize()?.width ?? 0) <= 760;
  expect(
    new Set(lanePositions.map((lane) => (isMobile ? lane?.x : lane?.y))).size,
  ).toBe(1);
  expect(
    new Set(lanePositions.map((lane) => (isMobile ? lane?.y : lane?.x))).size,
  ).toBe(3);

  await chapter.selectOption("3");
  await progress.selectOption("no_action_found");
  await noAction.getByRole("button", { name: /Separare le carriere/ }).click();
  const justice = page.getByRole("dialog", { name: /Separare le carriere/ });
  await expect(justice.getByText("Non attuato", { exact: true })).toBeVisible();
  await expect(
    justice.getByText(/Il referendum del 22–23 marzo 2026 lo ha respinto/),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await chapter.selectOption("");
  await progress.selectOption("");

  await ongoing
    .getByRole("button", { name: /allineare alla media UE il limite/ })
    .click();
  const cash = page.getByRole("dialog", { name: /allineare alla media UE/ });
  await expect(
    cash.getByText(/ha fissato la soglia italiana a 5.000 euro/),
  ).toBeVisible();
  await expect(
    cash.getByText(/Verificare l’allineamento alla media/),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  await progress.selectOption("fulfilled");
  await chapter.selectOption("14");
  await expect(
    otherDelivered.getByRole("button", {
      name: /Introdurre borse universitarie/,
    }),
  ).toHaveCount(0);
  const voucherCard = temporary.getByRole("button", {
    name: /Introdurre un buono scuola/,
  });
  await expect(ongoing).toHaveCount(0);
  await voucherCard.click();
  const voucher = page.getByRole("dialog", {
    name: "Introdurre un buono scuola",
  });
  await expect(voucher.getByText("Attuato", { exact: true })).toBeVisible();
  await expect(
    voucher.getByRole("heading", { name: "Scadenze e proroghe" }),
  ).toBeVisible();
  await expect(
    voucher.getByText(/La proroga per il 2027 è proposta/),
  ).toBeVisible();
  await expect(
    voucher.getByRole("heading", { name: "Cosa manca" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");

  await expect(chapter.getByRole("option")).toHaveCount(16);
  await chapter.selectOption("7");
  await progress.selectOption("in_progress");
  const waitingLists = page.getByRole("dialog", {
    name: "Ridurre le liste d’attesa sanitarie",
  });
  const card = ongoing.getByRole("button", {
    name: /Ridurre le liste d’attesa sanitarie/,
  });
  await card.click();
  await expect(
    waitingLists.getByRole("heading", { name: "Impegno dichiarato" }),
  ).toBeVisible();
  await expect(
    waitingLists.getByText(/due milioni di prenotazioni in più/),
  ).toBeVisible();
  await expect(
    waitingLists.getByRole("heading", { name: "Cosa manca" }),
  ).toBeVisible();
  await expect(
    waitingLists.getByText(/Completare l’attuazione del piano nelle Regioni/),
  ).toBeVisible();
  await expect(
    waitingLists.locator('time[datetime="2026-12-08"]'),
  ).toBeVisible();
  await waitingLists.getByText("Fonti originali", { exact: true }).click();
  await expect(
    waitingLists.getByRole("link", { name: /AGENAS/ }),
  ).toHaveAttribute("target", "_blank");
  await expect(
    waitingLists.getByRole("link", { name: /linee guida/i }),
  ).toBeVisible();
  await page.reload();
  await expect(
    waitingLists.getByRole("heading", { name: "Cosa è stato fatto" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(waitingLists).toBeHidden();
  await expect(chapter).toHaveValue("7");

  await progress.selectOption("no_action_found");
  await expect(
    results.getByText("Nessun impegno corrisponde ai filtri."),
  ).toBeVisible();
  await chapter.selectOption("4");
  await expect(
    results.getByText("Introdurre il conto unico fiscale", { exact: true }),
  ).toBeVisible();
  await expect(
    results.getByText(
      "Estendere la flat tax delle partite IVA a 100.000 euro",
      { exact: true },
    ),
  ).toBeHidden();

  await page.goto("/en/programs/?view=government&progress=fulfilled");
  await expect(
    page.getByRole("combobox", { name: "Status", exact: true }),
  ).toHaveValue("fulfilled");
  await expect(
    page.getByText("Replace the Citizenship Income", { exact: true }),
  ).toBeVisible();

  await page.goto(
    "/it/programs/?view=government&chapter=14&progress=in_progress&record=gov-impegno-buono-scuola",
  );
  await expect(voucher.getByText("Attuato", { exact: true })).toBeVisible();
});

test("programme documentary review is visible in both locales", async ({
  page,
}) => {
  for (const [locale, text] of [
    ["it", "Verifica documentale"],
    ["en", "Documentary review"],
  ] as const) {
    await page.goto(
      `/${locale}/programs/?view=government&record=gov-impegno-flussi-lavoro`,
    );
    const status = page
      .getByRole("dialog")
      .locator('[data-document-review="verified"]');
    await expect(status).toContainText(text);
    await page.goto(`/${locale}/data-quality/`);
    await expect(
      page.locator('[data-document-review-count="verified"] dd'),
    ).toHaveText("399");
    await expect(
      page.locator('[data-document-review-count="in-review"] dd'),
    ).toHaveText("0");
    const labels =
      locale === "it"
        ? [
            "Quesiti con testo integrale",
            "Quesiti con sola intestazione",
            "Quesiti non documentati",
          ]
        : [
            "Questions with full wording",
            "Questions with heading only",
            "Undocumented questions",
          ];
    const breakdown = await Promise.all(
      labels.map(async (label) => {
        const count = page
          .getByText(label, { exact: true })
          .locator("..")
          .locator("dd");
        await expect(count).toHaveText(/^\d+\/\d+$/);
        return (await count.innerText()).split("/").map(Number);
      }),
    );
    const archiveCount = Number(
      await page
        .getByText(
          locale === "it"
            ? "Rilevazioni nazionali nello storico"
            : "National polls in the archive",
          { exact: true },
        )
        .locator("..")
        .locator("dd")
        .innerText(),
    );
    expect(breakdown.map(([, total]) => total)).toEqual(
      labels.map(() => archiveCount),
    );
    expect(breakdown.reduce((sum, [count]) => sum + count, 0)).toBe(
      archiveCount,
    );
    expect(breakdown[0]?.[0]).toBeGreaterThan(0);
    expect(breakdown[1]?.[0]).toBeGreaterThan(0);
  }
});
