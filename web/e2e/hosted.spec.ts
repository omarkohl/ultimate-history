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

test("a visitor can look at the Anki cards of a note", async ({ page }) => {
  await page.goto(process.env.E2E_HOSTED_URL ?? "");
  await expect(page.getByRole("region", { name: "Timeline" })).toBeVisible();
  await page.keyboard.press("Control+k");
  await page
    .getByRole("combobox", { name: "Search notes and actions" })
    .fill("Otto von Bismarck");
  await page.keyboard.press("Enter");
  await page
    .getByRole("complementary", { name: "Selected note" })
    .getByRole("link", { name: "Open" })
    .click();

  await page.getByRole("button", { name: "Preview Anki cards" }).click();

  const dialog = page.getByRole("dialog", {
    name: "Anki cards of Otto von Bismarck",
  });
  await expect(dialog).toContainText("Card 1 of");
  await expect(dialog.frameLocator("iframe").locator("body")).not.toBeEmpty();
  await dialog.getByRole("button", { name: "Show answer" }).click();
  await expect(dialog).toContainText("(answer)");
});

test("a visitor finds the source code and the license of the content", async ({
  page,
}) => {
  await page.goto(process.env.E2E_HOSTED_URL ?? "");
  await page.getByRole("button", { name: "About", exact: true }).click();
  const about = page.getByRole("dialog", { name: "About Ultimate History" });
  await expect(
    about.getByRole("link", { name: "GitHub", exact: true }),
  ).toHaveAttribute("href", "https://github.com/omarkohl/ultimate-history");
  await expect(
    about.getByRole("link", { name: "CC BY-SA 4.0" }),
  ).toHaveAttribute("href", "https://creativecommons.org/licenses/by-sa/4.0/");
  await expect(about).toContainText("Source & license");
});

test("a visitor from a random link can read what the site is", async ({
  page,
}) => {
  await page.goto(process.env.E2E_HOSTED_URL ?? "");
  const open = page.getByRole("button", { name: "About", exact: true });
  await open.click();
  const dialog = page.getByRole("dialog", { name: "About Ultimate History" });
  await expect(dialog).toContainText("Anki");
  await expect(
    dialog.getByRole("link", { name: "Get the deck" }),
  ).toHaveAttribute("href", "https://ankiweb.net/shared/info/1816180599");

  await expect(
    dialog.getByRole("link", { name: "ultimatehistory.org" }),
  ).toHaveAttribute("href", "https://ultimatehistory.org/");

  await dialog.getByRole("heading", { level: 2 }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();

  await open.click();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("nothing is below the screen, a phone has About in the menu", async ({
  page,
}) => {
  await page.goto(process.env.E2E_HOSTED_URL ?? "");
  const below = () =>
    page.evaluate(
      () => document.documentElement.scrollHeight - window.innerHeight,
    );
  await expect(page.getByRole("region", { name: "Timeline" })).toBeVisible();
  expect(await below()).toBe(0);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.getByRole("button", { name: "Menu" }).click();
  expect(await below()).toBe(0);
  await page.getByRole("button", { name: "About", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "About Ultimate History" }),
  ).toBeVisible();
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

test("a shared link has a title, a text and a picture", async ({ request }) => {
  const response = await request.get(process.env.E2E_HOSTED_URL ?? "");
  const html = await response.text();
  for (const name of ["og:title", "og:description", "og:image:alt"]) {
    expect(html).toMatch(new RegExp(`property="${name}"\\s+content="[^"]+"`));
  }
  expect(html).toContain("https://ultimatehistory.org/preview-app.png");
});
