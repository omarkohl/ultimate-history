import { expect, test } from "@playwright/test";

test("a visitor browses the site and cannot edit", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") {
      problems.push(m.text());
    }
  });
  await page.goto(process.env.E2E_HOSTED_URL ?? "");
  const axis = page.getByRole("region", { name: "Timeline" });
  await expect(axis).toBeVisible();
  await expect(page.getByRole("button", { name: /^To do/ })).toHaveCount(0);

  await page.keyboard.press("Control+k");
  await page
    .getByRole("combobox", { name: "Search notes and actions" })
    .fill("Otto von Bismarck");
  await page.keyboard.press("Enter");
  await page
    .getByRole("complementary", { name: "Selected note" })
    .getByRole("link", { name: "Open" })
    .click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Otto von Bismarck" }),
  ).toBeVisible();
  const related = page.getByRole("list", {
    name: "Persons",
    exact: true,
  });
  await expect(related.getByRole("link").first()).toBeVisible();
  for (const way of [/^Otto von Bismarck → /, / → Otto von Bismarck$/]) {
    await expect(related.getByRole("img", { name: way }).first()).toBeVisible();
  }
  await expect(
    page.getByRole("complementary", { name: "Graph" }),
  ).toBeVisible();

  for (const name of [/^Edit/, /^Remove/, /^Delete/, /^Sync/, /^Add/]) {
    await expect(page.getByRole("button", { name })).toHaveCount(0);
  }
  await page.keyboard.press("n");
  await page.keyboard.press("e");
  await expect(page.getByRole("form")).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Known for" })).toHaveCount(0);

  await related.getByRole("link").first().click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Otto von Bismarck" }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Ultimate History" }).click();
  await expect(axis).toBeVisible();
  expect(problems).toEqual([]);
});

test("the browser tab has an icon", async ({ page }) => {
  await page.goto(process.env.E2E_HOSTED_URL ?? "");
  const width = await page.evaluate(async () => {
    const icon = new Image();
    icon.src =
      document.querySelector<HTMLLinkElement>("link[rel=icon]")?.href ?? "";
    await icon.decode().catch(() => undefined);
    return icon.naturalWidth;
  });
  expect(width).toBeGreaterThan(0);
});
