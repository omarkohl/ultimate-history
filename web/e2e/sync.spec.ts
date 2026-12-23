import { expect, test } from "@playwright/test";
import { dataFile, openApp, seedPerson } from "./helpers";

test("Ctrl+S syncs with Anki and the status bar shows the result", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Sync Person");
  await openApp(page);
  const status = page.getByRole("status");
  await expect(status).toContainText("No sync yet");

  await page.keyboard.press("Control+s");

  await expect(status).toContainText(
    /Last sync \d\d:\d\d: no validation errors/,
  );
  expect(dataFile("person.csv")).toContain("E2E Sync Person");
});

test("Import Anki edits runs from the header", async ({ page }) => {
  await openApp(page);

  await page.getByRole("button", { name: "Import Anki edits" }).click();

  await expect(page.getByRole("status")).toContainText(
    /Last sync \d\d:\d\d: no validation errors/,
  );
});

test("the palette offers Sync", async ({ page }) => {
  await openApp(page);
  await page.keyboard.press("Control+k");
  await page
    .getByRole("combobox", { name: "Search notes and actions" })
    .fill("Sync with Anki");
  await page.keyboard.press("Enter");

  await expect(page.getByRole("status")).toContainText(/Last sync \d\d:\d\d/);
});
