import { expect, test, type Page } from "@playwright/test";
import { openThroughPalette, seedPerson } from "./helpers";

const axis = (page: Page) => page.getByRole("group", { name: "Time axis" });
const bar = (page: Page, name: string) =>
  axis(page).getByRole("link", { name: new RegExp(`^${name},`) });

test("v shows the open note on the time axis and goes back to the editor", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Axis Person");
  await openThroughPalette(page, "E2E Axis Person");
  await page.keyboard.press("v");
  await expect(bar(page, "E2E Axis Person")).toBeFocused();
  await expect(bar(page, "E2E Axis Person")).toBeInViewport();
  await expect(
    page.getByRole("complementary", { name: "Selected note" }),
  ).toContainText("No relations");

  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { level: 2, name: "E2E Axis Person" }),
  ).toBeVisible();
});

test("filters stay after a trip to the editor", async ({ page, request }) => {
  await seedPerson(request, "E2E Filter One");
  await seedPerson(request, "E2E Filter Two");
  await page.goto("/");
  await page.getByRole("link", { name: "Explore" }).click();
  const filter = page.getByRole("searchbox", { name: "Filter by name" });
  await expect(filter).toBeVisible();
  await page.keyboard.press("/");
  await expect(filter).toBeFocused();
  await page.keyboard.type("e2e filter");
  await expect(axis(page).getByRole("link")).toHaveCount(2);

  await bar(page, "E2E Filter Two").click();
  await expect(
    page.getByRole("heading", { level: 2, name: "E2E Filter Two" }),
  ).toBeVisible();
  await page.goBack();
  await expect(axis(page).getByRole("link")).toHaveCount(2);
  await expect(bar(page, "E2E Filter Two")).toBeFocused();

  await page.getByRole("button", { name: /^Missing reverse/ }).click();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(bar(page, "E2E Filter One")).toBeAttached();
});

test("arrow keys walk the axis and zoom keeps the note in view", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Zoom Person");
  await openThroughPalette(page, "E2E Zoom Person");
  await page.keyboard.press("v");
  await expect(bar(page, "E2E Zoom Person")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(bar(page, "E2E Zoom Person")).not.toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(bar(page, "E2E Zoom Person")).toBeFocused();

  const width = async () =>
    (await bar(page, "E2E Zoom Person").boundingBox())?.width ?? 0;
  const before = await width();
  await page.keyboard.press("+");
  await expect.poll(width).toBeGreaterThan(before * 1.3);
  await expect(bar(page, "E2E Zoom Person")).toBeInViewport();
});

for (const library of ["React Flow", "Cytoscape.js"]) {
  test(`${library} shows the same notes`, async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Explore" }).click();
    await page.getByRole("link", { name: library }).click();
    const view = page.getByRole("group", { name: `Time axis, ${library}` });
    await expect(view).toBeVisible();
    await expect(
      view.locator("canvas, .react-flow__node").first(),
    ).toBeAttached();
  });
}

test("a type key leaves the time axis for the list", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Explore" }).click();
  await expect(axis(page)).toBeFocused();
  await page.keyboard.press("2");
  await expect(page.getByRole("list", { name: "Notes" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^2 Events/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
