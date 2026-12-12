import { expect, test } from "@playwright/test";
import { messages, type Locale } from "../../src/lib/messages";
import type { PoliticalMacroarea } from "../../src/lib/political-macroareas";

const macroareas = {
  left: { it: "Sinistra", en: "Left", color: "#ffc4cb" },
  centre: { it: "Centro", en: "Centre", color: "#ecddc2" },
  right: { it: "Destra", en: "Right", color: "#b4d7ff" },
  unclassified: { it: "Non attribuito", en: "Unclassified", color: "#b4c6d6" },
} satisfies Record<PoliticalMacroarea, Record<Locale | "color", string>>;

test("publishes the canonical macroarea codes, labels, colours and subject lookup", async ({
  request,
}) => {
  const response = await request.get("/data/v1/it/political-orientation.json");
  expect(response.ok()).toBe(true);
  const registry = await response.json();
  expect(Object.keys(registry.macroareas)).toEqual(Object.keys(macroareas));
  for (const [area, { it, en, color }] of Object.entries(macroareas)) {
    expect(registry.macroareas[area]).toMatchObject({
      labels: { it, en },
      color,
    });
  }
  expect(registry.current).toMatchObject({
    "it-ir-11": "right",
    "it-ir-41": "right",
    "it-ir-25": "centre",
    "it-ir-56": "centre",
    "it-ir-63": "left",
    avs: "left",
    "sindaci-scn": "unclassified",
  });
  expect(registry.subjects.avs.kind).toBe("joint-list");
  expect(registry.subjects.centrodestra).toBeUndefined();
  expect(registry.current.centrodestra).toBeUndefined();
  expect(registry.current["centre-lists"]).toBeUndefined();
});

test("reuses the homepage labels and palette on maps, the simulator and polling charts", async ({
  page,
}) => {
  for (const locale of ["it", "en"] as const) {
    const copy = messages[locale];
    await page.goto(`/${locale}/`);
    const card = page
      .locator(".party-cards .list-tile")
      .filter({ hasText: "Forza Italia" });
    await expect(card).toHaveAttribute("data-macroarea", "right");
    await expect(card.locator(".tile-alignment")).toHaveText(
      macroareas.right[locale],
    );
    const colour = (selector: string) =>
      page.locator(selector).evaluateAll((elements) =>
        elements.map((element) => {
          const styles = getComputedStyle(element);
          return [
            element.getAttribute("data-macroarea"),
            styles.getPropertyValue("--macroarea-color").trim(),
          ];
        }),
      );
    for (const [id, value] of await colour(
      ".party-cards [data-macroarea], #simulator tbody tr[data-macroarea]",
    )) {
      expect(value).toBe(macroareas[id as PoliticalMacroarea].color);
    }
    await expect(
      page
        .locator("#simulator tbody tr")
        .filter({ hasText: "MoVimento 5 Stelle" }),
    ).toHaveAttribute("data-macroarea", "left");

    const map = page.locator(".map-panel");
    for (const level of ["regions", "provinces", "municipalities"] as const) {
      await map.getByRole("button", { name: copy[level], exact: true }).click();
      await expect(
        map.locator(".map-areas [data-macroarea]").first(),
      ).toBeVisible();
      const swatches = await colour(".map-legend [data-macroarea]");
      expect(swatches.length).toBeGreaterThan(0);
      for (const [id, value] of swatches) {
        expect(value).toBe(macroareas[id as PoliticalMacroarea].color);
        await expect(
          map.locator(`.map-legend li:has([data-macroarea="${id}"])`),
        ).toHaveText(macroareas[id as PoliticalMacroarea][locale]);
      }
      const leader = map.locator(".map-areas [data-macroarea=right]").first();
      await expect(leader.locator("title")).toContainText(
        macroareas.right[locale],
      );
      await expect(
        map.locator(".map-areas [data-unavailable][data-macroarea]"),
      ).toHaveCount(0);
    }

    await page.goto(`/${locale}/polls/`);
    const panel = page.getByRole("region", {
      name: copy.politicalOrientation.title,
    });
    const rows = panel.locator(".orientation-row");
    await expect(rows).toHaveCount(4);
    for (const [id, value] of await colour(
      ".orientation-row[data-macroarea]",
    )) {
      expect(value).toBe(macroareas[id as PoliticalMacroarea].color);
      await expect(panel.locator(`[data-macroarea="${id}"] dt`)).toHaveText(
        macroareas[id as PoliticalMacroarea][locale],
      );
    }
  }
});

test("shows the same political labels in party pages and keeps programme coalitions distinct", async ({
  page,
}) => {
  for (const locale of ["it", "en"] as const) {
    await page.goto(`/${locale}/parties/#party=it-ir-56`);
    const drawer = page.getByRole("dialog");
    await expect(drawer.locator("[data-macroarea]")).toHaveText(
      macroareas.centre[locale],
    );
    await expect(
      drawer.getByText(
        locale === "it"
          ? /Centrodestra • schieramento nazionale/
          : /Centre-right • national electoral bloc/,
      ),
    ).toBeVisible();

    await page.goto(`/${locale}/programs/`);
    for (const [id, area] of Object.entries(macroareas).filter(
      ([id]) => id !== "unclassified",
    )) {
      await expect(
        page.locator(`.program-alignment-group[data-macroarea="${id}"] h3`),
      ).toHaveText(area[locale]);
    }

    await page.goto(`/${locale}/programs/?view=coalition`);
    await expect(page.locator("[data-coalition=centrodestra]")).toBeVisible();
    await expect(page.locator("[data-coalition=centrosinistra]")).toBeVisible();
    await expect(
      page.locator(".program-alignment-group[data-macroarea]"),
    ).toHaveCount(0);
  }
});
