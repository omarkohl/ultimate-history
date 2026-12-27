import { expect, test } from "@playwright/test";
import { openApp } from "./helpers";

test("the language is chosen, remembered and set on the page", async ({
  page,
}) => {
  await openApp(page);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByLabel("Language").selectOption("de");
  await expect(page.getByRole("link", { name: "Zeitleiste" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");

  await page.reload();
  await expect(page.getByRole("link", { name: "Zeitleiste" })).toBeVisible();
  await page.getByLabel("Sprache").selectOption("en");
  await expect(page.getByRole("link", { name: "Timeline" })).toBeVisible();
});

test("a link of a deck opens the app in its language, a choice replaces it", async ({
  page,
}) => {
  await page.goto("/?lang=es");
  await page.getByLabel("Idioma").selectOption("de");
  await page.reload();
  await expect(page.getByLabel("Sprache")).toHaveValue("de");
});

test.describe("a Spanish browser on a phone", () => {
  test.use({ locale: "es-MX", viewport: { width: 390, height: 800 } });

  test("gets Spanish, and has the choice in the menu", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Menú" }).click();
    await expect(page.getByLabel("Idioma")).toHaveValue("es");
    await page.getByLabel("Idioma").selectOption("en");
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
