import { expect, test } from "@playwright/test";
import { seedPerson } from "./helpers";

test.use({
  viewport: { width: 768, height: 1024 },
  isMobile: true,
  hasTouch: true,
});

test("an upright tablet shows the list next to the note or the graph", async ({
  page,
  request,
}) => {
  await seedPerson(request, "Tablet Reader");
  await seedPerson(request, "Tablet Second");
  await page.goto("/");
  const search = page.getByRole("combobox", { name: "Search and filter" });
  const list = page.getByRole("list", { name: "Notes" });
  const title = (name: string) => page.getByRole("heading", { level: 2, name });
  await search.fill("Tablet");
  await list.getByRole("link", { name: "Tablet Reader" }).tap();
  await expect(title("Tablet Reader")).toBeInViewport({ ratio: 1 });
  await expect(search).toBeVisible();

  await list.getByRole("link", { name: "Tablet Second" }).tap();
  await expect(title("Tablet Second")).toBeInViewport({ ratio: 1 });

  await page.getByRole("button", { name: "Graph", exact: true }).tap();
  await expect(
    page.getByRole("group", { name: "Neighborhood graph" }),
  ).toBeInViewport();
  await expect(title("Tablet Second")).toBeHidden();
  await expect(list).toBeVisible();
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBe(768);
});

test("a phone on its side still shows one screen at a time", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await seedPerson(request, "Sideways Reader");
  await page.goto("/");
  await page
    .getByRole("combobox", { name: "Search and filter" })
    .fill("Sideways Reader");
  const list = page.getByRole("list", { name: "Notes" });
  await list.getByRole("link", { name: "Sideways Reader" }).tap();
  await expect(
    page.getByRole("heading", { level: 2, name: "Sideways Reader" }),
  ).toBeVisible();
  await expect(list).toBeHidden();
});
