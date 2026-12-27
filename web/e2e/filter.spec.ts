import { expect, test } from "@playwright/test";
import { openApp, seedPerson, seedQuestion } from "./helpers";

const ASIA = "UH::Region::Asia";
const EUROPE = "UH::Region::Europe";
const WAR = "UH::Theme::War";
const NEW = "UH::Period::19th_Century";

test("tags are combined in the menu and the list says what it hides", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Tags One", [NEW, ASIA]);
  await seedPerson(request, "E2E Tags Two", [NEW, EUROPE]);
  await seedPerson(request, "E2E Tags Three", [NEW, EUROPE, WAR]);
  await openApp(page);
  const list = page.getByRole("list", { name: "Notes" });
  const search = page.getByRole("combobox", { name: "Search and filter" });
  await search.fill("e2e tags");
  await expect(list.getByRole("link")).toHaveCount(3);

  await page.getByRole("button", { name: /^Tags/ }).click();
  const tags = page.getByRole("combobox", { name: "Search tags" });
  await tags.fill("asia");
  await page.keyboard.press("Enter");
  await expect(list.getByRole("link")).toHaveText(["E2E Tags One"]);
  await tags.fill("war");
  await page.keyboard.press("Enter");
  await expect(list.getByRole("link")).toHaveCount(0);
  await tags.fill("");
  await page.getByRole("option", { name: /^✓?Europe \d/ }).click();
  await expect(list.getByRole("link")).toHaveText(["E2E Tags Three"]);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Choose tags" })).toHaveCount(
    0,
  );
  await expect(page.getByText(/^Filter on: 1 of \d+ shown/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^1 Persons \(1 of/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Remove filter War" }).click();
  await expect(list.getByRole("link")).toHaveCount(3);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByText(/^Filter on/)).toHaveCount(0);
  await expect(search).toHaveValue("");
});

test("the search box finds tags too", async ({ page, request }) => {
  await seedPerson(request, "E2E Search Person", [NEW, ASIA, WAR]);
  await openApp(page);
  await page.keyboard.press("/");
  await page.keyboard.type("theme war");
  await expect(
    page.getByRole("listbox", { name: "Matching filters" }),
  ).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  const search = page.getByRole("combobox", { name: "Search and filter" });
  await expect(search).toHaveValue("");
  await expect(page.getByRole("list", { name: "Active filters" })).toHaveText(
    /War/,
  );
  await expect(
    page.getByRole("link", { name: "E2E Search Person" }),
  ).toBeAttached();
  await page.keyboard.press("Backspace");
  await expect(page.getByText(/^Filter on/)).toHaveCount(0);
});

test("one filter for types, years and text holds in both views", async ({
  page,
  request,
}) => {
  const about = await seedPerson(request, "E2E Both Person");
  await seedQuestion(request, "E2E Both question?", about.guid);
  await openApp(page);
  const list = page.getByRole("list", { name: "Notes" });
  const axis = page.getByRole("group", { name: "Time axis" });
  const chips = page.getByRole("list", { name: "Active filters" });
  await page
    .getByRole("combobox", { name: "Search and filter" })
    .fill("e2e both");
  await expect(list.getByRole("link")).toHaveText([
    "E2E Both Person",
    "E2E Both question?",
  ]);

  await page.getByRole("button", { name: /^3 QA/ }).click();
  await expect(list.getByRole("link")).toHaveText(["E2E Both question?"]);
  await page.getByRole("button", { name: /^Time/ }).click();
  await page.getByLabel("From").fill("1840");
  await page.getByLabel("To", { exact: true }).fill("1845");
  await page.keyboard.press("Enter");
  await expect(chips.getByRole("listitem")).toHaveText([
    /e2e both/,
    /QA/,
    /1840–1845/,
  ]);
  await expect(list.getByRole("link")).toHaveCount(1);

  // A question has no dates: the timeline shows it at its note.
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Timeline" })
    .click();
  await expect(chips.getByRole("listitem")).toHaveCount(3);
  await expect(axis.getByRole("link")).toHaveText([/E2E Both Person.*\?1/]);
  await expect(page.getByText(/^Filter on: 1 of \d+ shown/)).toBeVisible();
  await axis.getByRole("link").click();
  const card = page.getByRole("complementary", { name: "Selected note" });
  await card.getByRole("link", { name: "E2E Both question?" }).click();
  await expect(card).toContainText("Shown at its related notes");

  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.keyboard.press("v");
  await expect(
    page.getByRole("heading", { level: 2, name: "E2E Both question?" }),
  ).toBeVisible();
  await expect(chips).toHaveCount(0);
});

test("typed years become a time filter", async ({ page }) => {
  await openApp(page);
  await page.keyboard.press("/");
  await page.keyboard.type("500-400 BCE");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("list", { name: "Active filters" })).toHaveText(
    /500 BCE–400 BCE/,
  );
});

test("a named period is a time filter", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: /^Time/ }).click();
  await page.getByRole("option", { name: /Edo period/ }).click();
  await expect(page.getByRole("list", { name: "Active filters" })).toHaveText(
    /Edo period \(1603–1868\)/,
  );
  await expect(
    page.getByRole("link", { name: "Tokugawa Ieyasu", exact: true }),
  ).toBeVisible();
});

test("the filter menus stay inside the window", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page);
  for (const name of ["Time", "Tags", "To do"]) {
    await page.getByRole("button", { name }).click();
    const box = await page.getByRole("dialog").boundingBox();
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(1280);
    expect(await page.evaluate(() => window.scrollX)).toBe(0);
    await page.keyboard.press("Escape");
  }
});
