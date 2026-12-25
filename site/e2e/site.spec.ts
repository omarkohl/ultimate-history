import { expect, test } from "@playwright/test";

test("leads to the deck, the app and the source code", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "Get the deck" }),
  ).toHaveAttribute("href", "https://ankiweb.net/shared/info/1816180599");
  await expect(
    page.getByRole("link", { name: "Open the app" }),
  ).toHaveAttribute("href", "https://app.ultimatehistory.org");
  await expect(
    page.getByRole("link", { name: "GitHub", exact: true }),
  ).toHaveAttribute("href", "https://github.com/omarkohl/ultimate-history");
});

test("a card shows its answer and turns back", async ({ page }) => {
  await page.goto("/");
  const card = page.getByRole("figure", { name: "Who is this?" });
  const answer = card.getByRole("img", { name: /Abraham Lincoln/ });
  await expect(answer).toHaveCount(0);

  await card.getByRole("button", { name: "Show answer" }).click();
  await expect(answer).toBeVisible();

  await card.getByRole("button", { name: "Show question" }).click();
  await expect(answer).toHaveCount(0);
});

test("without JavaScript the answers are visible", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.goto("/");
  await expect(
    page.getByRole("img", { name: /Abraham Lincoln/ }),
  ).toBeVisible();
  await expect(page.getByRole("button")).toHaveCount(0);
});

for (const width of [320, 390, 820, 1440]) {
  test(`fits a screen of ${String(width)} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBe(0);
  });
}
