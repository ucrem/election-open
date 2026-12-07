import { expect, test } from "@playwright/test";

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

  await page
    .getByRole("button", { name: "Confronta per tema", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Proposte presentate insieme" }),
  ).toBeVisible();
  await page.getByLabel("Tema", { exact: true }).selectOption("energy");
  await expect(
    page.getByRole("heading", { name: "Comunità energetiche" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/topic=energy/);

  await page.getByRole("button", { name: "Governo", exact: true }).click();
  await page.getByLabel("Tema", { exact: true }).selectOption("health");
  await page.getByRole("button", { name: /^Liste d.attesa/ }).click();
  await expect(page.getByRole("link", { name: /AGENAS/ })).toHaveAttribute(
    "target",
    "_blank",
  );
  await page
    .getByRole("button", { name: "Archivio 2022", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Politiche del 25 settembre 2022" }),
  ).toBeVisible();

  await page.goto("/en/programs/?party=it-ir-29");
  await expect(
    page.getByRole("heading", { name: "Election programs" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Entries linked to this party" }),
  ).toBeVisible();
});
