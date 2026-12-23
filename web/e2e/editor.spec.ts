import { expect, test } from "@playwright/test";
import {
  dataFile,
  openApp,
  openThroughPalette,
  seedPerson,
  spareTags,
} from "./helpers";

test("open a note through the palette, edit a field, see it in the file", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Palette Person");
  await openThroughPalette(page, "E2E Palette Person");

  await page.getByRole("button", { name: /^Edit Known for:/ }).click();
  await page.getByLabel("Known for").fill("Edited in the browser");
  await page.keyboard.press("Control+Enter");

  await expect(
    page.getByRole("button", {
      name: /^Edit Known for: Edited in the browser/,
    }),
  ).toBeVisible();
  await expect
    .poll(() => dataFile("person.csv"))
    .toContain("Edited in the browser");
});

test("the page title names what is open", async ({ page, request }) => {
  await seedPerson(request, "E2E Title Person");
  await openApp(page);
  await expect(page).toHaveTitle("Ultimate History");
  await openThroughPalette(page, "E2E Title Person");
  await expect(page).toHaveTitle("E2E Title Person – Ultimate History");
  await page.keyboard.press("v");
  await expect(page).toHaveTitle("Explore – Ultimate History");
  await page.getByRole("link", { name: "Ultimate History" }).click();
  await expect(page).toHaveTitle("Ultimate History");
  await expect(page.getByText("Select a note.")).toBeVisible();
});

test("the name stays in view while the note scrolls", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Sticky Person");
  await openThroughPalette(page, "E2E Sticky Person");
  await page
    .getByRole("button", { name: "Delete note" })
    .scrollIntoViewIfNeeded();
  await expect(
    page.getByRole("heading", { level: 2, name: "E2E Sticky Person" }),
  ).toBeInViewport({ ratio: 1 });
});

test("a stale save shows the conflict inside the open editor", async ({
  page,
  request,
}) => {
  const { id, version } = await seedPerson(request, "E2E Conflict Person");
  await openThroughPalette(page, "E2E Conflict Person");
  await page.getByRole("button", { name: /^Edit Known for:/ }).click();
  await page.getByLabel("Known for").fill("My browser edit");

  const other = await request.patch(`/api/notes/${id}`, {
    data: { version, fields: { known_for: "Edited elsewhere" } },
  });
  expect(other.ok(), await other.text()).toBe(true);
  await page.keyboard.press("Control+Enter");

  await expect(page.getByLabel("Known for")).toHaveAccessibleDescription(
    /changed since it was read/,
  );
  await expect(page.getByLabel("Known for")).toHaveValue("My browser edit");
});

test("two quick tag adds keep both tags", async ({ page, request }) => {
  await seedPerson(request, "E2E Tag Person");
  await openThroughPalette(page, "E2E Tag Person");

  const [first = "", second = ""] = await spareTags(request, 2);
  const input = page.getByLabel("Add tag");
  await input.fill(first);
  await input.press("Enter");
  await input.fill(second);
  await input.press("Enter");

  const tags = page.getByRole("group", { name: "Tags" });
  await expect(tags.getByText(first)).toBeVisible();
  await expect(tags.getByText(second)).toBeVisible();
  await expect
    .poll(() => dataFile("person.csv"))
    .toMatch(new RegExp(`E2E Tag Person[^\\n]*${first}[^\\n]*${second}`));
});

test("the delete dialog traps Tab, ignores global keys and the list gets focus", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Delete Person");
  await openThroughPalette(page, "E2E Delete Person");

  await page.getByRole("button", { name: "Delete note" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Confirm delete" });
  await expect(dialog).toBeVisible();

  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Tab");
    await expect(
      dialog.getByRole("button").and(page.locator(":focus")),
    ).toHaveCount(1);
  }
  for (const key of ["n", "j", "?", "Control+k", "2"]) {
    await page.keyboard.press(key);
  }
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { level: 2, name: "E2E Delete Person" }),
  ).toBeVisible();
  await expect(dialog).toBeVisible();

  await dialog.getByRole("button", { name: "Delete" }).click();

  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("list", { name: "Notes" }).getByRole("link").first(),
  ).toBeFocused();
  await expect
    .poll(() => dataFile("person.csv"))
    .not.toContain("E2E Delete Person");
});

test("u undoes the last change", async ({ page, request }) => {
  await seedPerson(request, "E2E Undo Person");
  await openThroughPalette(page, "E2E Undo Person");
  await page.getByRole("button", { name: /^Edit Known for:/ }).click();
  await page.getByLabel("Known for").fill("Undo me");
  await page.keyboard.press("Control+Enter");
  await expect.poll(() => dataFile("person.csv")).toContain("Undo me");

  await page.keyboard.press("u");

  await expect(page.getByText("Undone", { exact: true })).toBeVisible();
  await expect.poll(() => dataFile("person.csv")).not.toContain("Undo me");
});
