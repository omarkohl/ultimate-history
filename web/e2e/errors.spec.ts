import { expect, test } from "@playwright/test";
import { openApp, openThroughPalette, seedPerson, spareTags } from "./helpers";

test.use({ viewport: { width: 1280, height: 600 } });

test("a refused star shows its error in the row, until there is room", async ({
  page,
  request,
}) => {
  const center = await seedPerson(request, "E2E Errors Center");
  for (let i = 1; i <= 12; i++) {
    const name = `E2E Errors Friend ${String(i).padStart(2, "0")}`;
    const friend = await seedPerson(request, name);
    const put = await request.put(
      `/api/notes/${center.id}/relations/${friend.id}`,
      { data: { description: "test", important: i <= 5 } },
    );
    expect(put.ok(), await put.text()).toBe(true);
  }
  await openThroughPalette(page, "E2E Errors Center");
  const row = (n: string) =>
    page.getByRole("listitem").filter({ hasText: `E2E Errors Friend ${n}` });
  const star = (n: string) =>
    page.getByRole("button", { name: `Important: E2E Errors Friend ${n}` });

  await star("12").click();
  const error = row("12").getByRole("alert");
  await expect(error).toContainText("already has 5 important person relations");
  await expect(error).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("alert")).toHaveCount(1);

  await star("01").click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a tag that cannot be saved shows its error at the tags", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Errors Labels");
  const [tag = ""] = await spareTags(request, 1);
  await openThroughPalette(page, "E2E Errors Labels");
  await page.route("**/api/changesets", (route) => route.abort());

  const tags = page.getByRole("group", { name: "Tags" });
  await tags.getByLabel("Add tag").fill(tag);
  await page.keyboard.press("Enter");

  await expect(tags.getByRole("alert")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("alert")).toHaveCount(1);
});

test("a refused new note leads to the first wrong field", async ({ page }) => {
  await openApp(page);
  await page.keyboard.press("n");
  const form = page.getByRole("form", { name: "New person" });
  await form.getByRole("button", { name: "Create" }).click();

  const name = form.getByLabel("Name");
  await expect(name).toBeFocused();
  await expect(name).toBeInViewport({ ratio: 1 });
  await expect(form.getByRole("alert").first()).toBeInViewport({ ratio: 1 });
});

test("a failed sync shows its error at the button", async ({ page }) => {
  await openApp(page);
  await page.route("**/api/sync", (route) => route.abort());
  await page.keyboard.press("Control+s");

  const anki = page.getByRole("group", { name: "Anki" });
  await expect(anki.getByRole("alert")).toContainText("Sync failed");
  await anki.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
