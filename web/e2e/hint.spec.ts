import { expect, test } from "@playwright/test";
import { openThroughPalette, seedPerson } from "./helpers";

test("a ? button explains the graph on hover, by click and by key", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Hint Person");
  await openThroughPalette(page, "E2E Hint Person");
  const graph = page.getByRole("complementary", { name: "Graph" });
  const help = graph.getByRole("button", { name: "About the graph" });
  const text = page.getByText("An arrow in a circle is a one-way relation");
  await expect(text).toBeHidden();

  await help.hover();
  await expect(text).toBeInViewport({ ratio: 1 });
  const box = await page.getByRole("note").boundingBox();
  expect(box?.width).toBeGreaterThan(250);
  await page.mouse.move(400, 400);
  await expect(text).toBeHidden();

  await help.click();
  await page.mouse.move(400, 400);
  await expect(text).toBeVisible();
  await page.mouse.click(400, 400);
  await expect(text).toBeHidden();

  await help.press("Enter");
  await expect(text).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(text).toBeHidden();
  await expect(help).toBeFocused();
});

test("the filters, the relations and the timeline have a ? button", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Hint Places");
  await openThroughPalette(page, "E2E Hint Places");
  const cases = [
    ["Tags", "About the choice of tags", "Tags of different groups"],
    ["Time", "About the years", "7 million BCE"],
    [null, "About relations", "are on the Anki card"],
  ] as const;
  for (const [menu, name, text] of cases) {
    if (menu !== null) {
      await page.getByRole("button", { name: `${menu} ▾` }).click();
    }
    await page.getByRole("button", { name }).click();
    await expect(page.getByText(text)).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Escape");
    await expect(page.getByText(text)).toBeHidden();
    await page.keyboard.press("Escape");
  }
  await page.goto("/#/timeline");
  await page.getByRole("button", { name: "About the timeline" }).click();
  await expect(page.getByText("Drag anywhere to move")).toBeInViewport({
    ratio: 1,
  });
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "About the bar with all time" })
    .click();
  await expect(page.getByText("10 times further")).toBeInViewport({ ratio: 1 });
});
