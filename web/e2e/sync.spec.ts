import { expect, test, type Page } from "@playwright/test";
import { noteFile, openApp, seedPerson } from "./helpers";

const sync = (page: Page) => page.getByRole("button", { name: "Sync" });
const DONE = /^Last sync \d\d:\d\d: no validation errors$/;

test("Ctrl+S syncs with Anki and shows the result", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Sync Person");
  await openApp(page);
  await expect(sync(page)).toHaveAttribute("title", "No sync yet");

  await page.keyboard.press("Control+s");

  await expect(sync(page)).toHaveAttribute("title", DONE);
  await expect(
    page.getByText("Sync done: no validation errors"),
  ).toBeInViewport();
  expect(noteFile("E2E Sync Person")).not.toBe("");
});

test("the button in the header syncs too", async ({ page }) => {
  await openApp(page);

  await sync(page).click();

  await expect(sync(page)).toHaveAttribute("title", DONE);
});

test("the palette offers Sync", async ({ page }) => {
  await openApp(page);
  await page.keyboard.press("Control+k");
  await page
    .getByRole("combobox", { name: "Search notes and actions" })
    .fill("Sync with Anki");
  await page.keyboard.press("Enter");

  await expect(sync(page)).toHaveAttribute("title", DONE);
});

test("the local app has About too, and nothing below the screen", async ({
  page,
}) => {
  await openApp(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight - window.innerHeight,
    ),
  ).toBe(0);
  await page.getByRole("button", { name: "About", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "About Ultimate History" }),
  ).toBeVisible();
});
