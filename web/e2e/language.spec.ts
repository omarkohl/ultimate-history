import { expect, test, type Page } from "@playwright/test";
import { openApp, openThroughPalette, seedPerson } from "./helpers";

/** `button` and `field` are in the language that the app has now. */
async function choose(
  page: Page,
  button: string,
  field: string,
  value: string,
): Promise<void> {
  await page.getByRole("button", { name: button, exact: true }).click();
  await page
    .getByRole("combobox", { name: field, exact: true })
    .selectOption(value);
}

test("the language is chosen, remembered and set on the page", async ({
  page,
}) => {
  await openApp(page);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await choose(page, "Language", "App", "de");
  await expect(page.getByRole("link", { name: "Zeitleiste" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");

  await page.reload();
  await expect(page.getByRole("link", { name: "Zeitleiste" })).toBeVisible();
  await choose(page, "Sprache", "App", "en");
  await expect(page.getByRole("link", { name: "Timeline" })).toBeVisible();
});

test("a link of a deck opens the app in its language, a choice replaces it", async ({
  page,
}) => {
  await page.goto("/?lang=es");
  await choose(page, "Idioma", "Aplicación", "de");
  await page.reload();
  await expect(page.getByRole("button", { name: "Sprache" })).toBeVisible();
});

test("a translation is edited next to the English text and used everywhere", async ({
  page,
  request,
}) => {
  const { id, guid, version } = await seedPerson(request, "E2E English Person");
  await openThroughPalette(page, "E2E English Person");
  await choose(page, "Language", "Notes", "de");
  await page.keyboard.press("Escape");

  const edit = page.getByRole("button", { name: /^Edit Name \(Deutsch\)/ });
  await expect(page.locator(".translation").first()).toContainText(
    "not translated",
  );
  await edit.click();
  await page.getByLabel("Name (Deutsch)").fill("E2E Deutsche Person");
  await page.keyboard.press("Enter");
  const heading = page.getByRole("heading", { level: 2 });
  await expect(heading).toHaveText("E2E Deutsche Person");
  await expect(
    page.getByRole("button", { name: /^Edit Name: E2E English Person/ }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Preview Anki cards" }).click();
  const dialog = page.getByRole("dialog", { name: /Deutsche Person/ });
  await expect(dialog).toContainText("Bekannt für → Name");
  await page.keyboard.press("Escape");

  await page.getByLabel("Search and filter").fill("Deutsche Person");
  await expect(page.locator(".note-list a")).toHaveText([
    "E2E Deutsche Person",
  ]);
  await page.getByRole("button", { name: /^To do/ }).click();
  await page.getByRole("button", { name: /^Missing translation/ }).click();
  await expect(page.locator(".note-list a")).toHaveCount(1);

  const saved = await request.get(`/api/notes/${id}`);
  expect(await saved.json()).toMatchObject({
    guid,
    name: "E2E English Person",
    translations: { de: { texts: { name: "E2E Deutsche Person" } } },
  });
  expect(((await saved.json()) as { version: string }).version).not.toBe(
    version,
  );
});

test.describe("a Spanish browser on a phone", () => {
  test.use({ locale: "es-MX", viewport: { width: 390, height: 800 } });

  test("gets Spanish, and has the choice in the menu", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Menú" }).click();
    await expect(page.getByLabel("Aplicación")).toHaveValue("es");
    await page.getByLabel("Aplicación").selectOption("en");
    await expect(page.getByRole("button", { name: "Menu" })).toBeVisible();
  });

  test("the German app fits a narrow screen", async ({ page }) => {
    await page.goto("/?lang=de");
    await expect(page.getByRole("link", { name: "Zeitleiste" })).toBeVisible();
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(over).toBeLessThanOrEqual(0);
  });
});
