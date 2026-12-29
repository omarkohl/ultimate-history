import { expect, test, type Locator, type Page } from "@playwright/test";
import { seedPerson } from "./helpers";

const WIDTH = 390;
const HEIGHT = 844;

test.use({
  viewport: { width: WIDTH, height: HEIGHT },
  isMobile: true,
  hasTouch: true,
});

const list = (page: Page) => page.getByRole("list", { name: "Notes" });
const title = (page: Page, name: string) =>
  page.getByRole("heading", { level: 2, name });

async function openNote(page: Page, name: string): Promise<void> {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Search and filter" }).fill(name);
  await list(page).getByRole("link", { name }).tap();
  await expect(title(page, name)).toBeVisible();
}

async function expectOnScreen(target: Locator): Promise<void> {
  await expect(target).toBeVisible();
  await expect
    .poll(async () => {
      const box = await target.boundingBox();
      return (
        box !== null &&
        box.x >= 0 &&
        box.y >= 0 &&
        box.x + box.width <= WIDTH &&
        box.y + box.height <= HEIGHT
      );
    })
    .toBe(true);
}

test("a phone shows the list or the note, not both", async ({
  page,
  request,
}) => {
  await seedPerson(request, "Phone Reader");
  await openNote(page, "Phone Reader");
  await expect(list(page)).toBeHidden();

  await page.getByRole("link", { name: "Back to the list" }).tap();
  await expect(list(page)).toBeVisible();
  await expect(title(page, "Phone Reader")).toHaveCount(0);
});

test("a note opens at its start, and the way back keeps the place", async ({
  page,
}) => {
  await page.goto("/");
  const links = list(page).getByRole("link");
  const far = links.nth(60);
  await far.scrollIntoViewIfNeeded();
  await far.tap();
  const detail = page.getByRole("region", { name: "Detail" });
  const related = detail
    .getByRole("region", { name: "Relations" })
    .getByRole("listitem")
    .getByRole("link")
    .last();
  await related.scrollIntoViewIfNeeded();
  const place = () => detail.evaluate((el) => el.scrollTop);
  await expect.poll(place).toBeGreaterThan(300);
  const before = await place();
  await related.tap();
  await expect.poll(place).toBe(0);
  // A slow picture must not move the place on the way back.
  await page.route("**/media/**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });

  await page.goBack();
  await expect
    .poll(async () => Math.abs((await place()) - before))
    .toBeLessThan(5);
  await page.getByRole("link", { name: "Back to the list" }).tap();
  await expect(far).toBeInViewport();
});

test("the filters fit on a phone and can be closed", async ({ page }) => {
  await page.goto("/");
  await expect(list(page)).toBeVisible();
  await expect(page.getByRole("button", { name: /Persons/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Filters" }).tap();
  for (const [button, name] of [
    ["Time", "Choose years or a period"],
    ["Tags", "Choose tags"],
    ["To do", "Choose data gaps"],
  ] as const) {
    await page.getByRole("button", { name: button }).tap();
    const sheet = page.getByRole("dialog", { name });
    await expectOnScreen(sheet);
    await sheet.getByRole("button", { name: "Close" }).tap();
    await expect(sheet).toHaveCount(0);
  }
  await page.getByRole("button", { name: /^Persons/ }).tap();
  await expect(page.getByRole("button", { name: "Filters 1" })).toBeVisible();
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBe(WIDTH);
});

test("a tap in the graph shows the relation, then opens the note", async ({
  page,
  request,
}) => {
  const from = await seedPerson(request, "Graph Tapper");
  const to = await seedPerson(request, "Graph Target");
  await request.put(`/api/notes/${from.id}/relations/${to.id}`, {
    data: { description: "taught the target", one_way: true },
  });
  await openNote(page, "Graph Tapper");
  await page.getByRole("button", { name: "Graph", exact: true }).tap();
  const graph = page.getByRole("group", { name: "Neighborhood graph" });
  await expectOnScreen(graph);
  await graph.getByRole("link", { name: /^Graph Target/ }).tap();
  await expect(graph).toContainText("taught the target");
  await expect(page).toHaveURL(new RegExp(from.id));

  await graph.getByRole("link", { name: "Open", exact: true }).tap();
  await expect(page).toHaveURL(new RegExp(to.id));
});

test("an edit can be saved, canceled and undone without a keyboard", async ({
  page,
  request,
}) => {
  await seedPerson(request, "Thumb Editor");
  await openNote(page, "Thumb Editor");
  const edit = page.getByRole("button", { name: /^Edit Known for/ });
  const field = page.getByRole("textbox", { name: "Known for" });

  await edit.tap();
  await field.fill("a mistake");
  await page.getByRole("button", { name: "Cancel" }).tap();
  await expect(edit).toHaveAccessibleName(/only a test/);

  await edit.tap();
  await field.fill("a good change");
  await page.getByRole("button", { name: "Save" }).tap();
  await expect(edit).toHaveAccessibleName(/a good change/);

  await page.getByRole("button", { name: "Menu" }).tap();
  await page.getByRole("button", { name: "Undo last change" }).tap();
  await expect(edit).toHaveAccessibleName(/only a test/);
});

test("the timeline keeps the selected note in view above its card", async ({
  page,
  request,
}) => {
  await seedPerson(request, "Axis Walker");
  await openNote(page, "Axis Walker");
  await page.getByRole("link", { name: "Timeline" }).tap();
  const card = page.getByRole("complementary", { name: "Selected note" });
  await expectOnScreen(card);
  const bar = page.getByRole("link", { name: /^Axis Walker, / });
  await expectOnScreen(bar.getByText("Axis Walker"));
  const boxes = await Promise.all([bar.boundingBox(), card.boundingBox()]);
  expect((boxes[0]?.y ?? 0) + (boxes[0]?.height ?? 0)).toBeLessThanOrEqual(
    boxes[1]?.y ?? 0,
  );
  await expectOnScreen(page.getByRole("group", { name: "All time" }));
  await expectOnScreen(page.getByRole("button", { name: "Fit" }));
  await expect(page.getByRole("button", { name: "Zoom in" })).toBeHidden();
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBe(WIDTH);
  expect(boxes[1]?.width).toBeGreaterThan(WIDTH * 0.9);

  await card.getByRole("link", { name: "Edit" }).tap();
  await expect(title(page, "Axis Walker")).toBeVisible();
});

test("the card on the timeline shrinks to one line and comes back", async ({
  page,
  request,
}) => {
  await seedPerson(request, "Card Shrinker");
  await openNote(page, "Card Shrinker");
  await page.getByRole("link", { name: "Timeline" }).tap();
  const card = page.getByRole("complementary", { name: "Selected note" });
  const zoom = page.getByRole("group", { name: "Zoom" });
  await expect(card).toContainText("is only a test");

  await card.getByRole("button", { name: "Show less" }).tap();
  await expect(card).not.toContainText("is only a test");
  await expect(card).toContainText("Card Shrinker");
  await expect(zoom).toBeVisible();
  expect((await card.boundingBox())?.height).toBeLessThan(60);

  await card.getByRole("button", { name: "Show more" }).tap();
  await expect(card).toContainText("is only a test");
  await expectOnScreen(card.getByRole("link", { name: "Edit" }));
  await expect(zoom).toBeVisible();

  await card.getByRole("button", { name: "Show less" }).tap();
  await card.getByRole("button", { name: "Close" }).tap();
  await expect(card).toHaveCount(0);
  await expect(zoom).toBeVisible();
});

test("the header of the timeline can be hidden and stays hidden", async ({
  page,
  request,
}) => {
  await seedPerson(request, "Header Hider");
  await openNote(page, "Header Hider");
  await page.getByRole("link", { name: "Timeline" }).tap();
  const card = page.getByRole("complementary", { name: "Selected note" });
  const axis = page.getByRole("group", { name: "Time axis" });
  const search = page.getByRole("combobox", { name: "Search and filter" });
  const hide = page.getByRole("button", { name: "Hide the header" });
  const show = page.getByRole("button", { name: "Show the header" });
  const views = page.getByRole("navigation", { name: "View" });
  const height = async () => (await axis.boundingBox())?.height ?? 0;
  await expect(card).toContainText("is only a test");
  const before = await height();

  await hide.tap();
  await expect(views).toHaveCount(0);
  await expect(search).toBeHidden();
  await expect(page.getByRole("group", { name: "All time" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Fit" })).toBeHidden();
  expect((await axis.boundingBox())?.y).toBeLessThan(40);
  expect(await height()).toBeGreaterThan(before + 120);
  const years = page.locator(".seen-years");
  await expectOnScreen(years);
  const seen = await years.textContent();
  await axis.evaluate((el) => {
    el.scrollLeft -= 300;
  });
  await expect(years).not.toHaveText(seen ?? "");
  await expect(card).toContainText("is only a test");
  // It must stay clear that a filter hides notes.
  await expectOnScreen(page.getByTitle(/^Filter on: 1 of/));

  await page.reload();
  await expect(show).toBeVisible();
  await expect(views).toHaveCount(0);
  await card.getByRole("link", { name: "Edit" }).tap();
  await expect(views).toBeVisible();
  await page.goBack();
  await expect(views).toHaveCount(0);

  await show.tap();
  await expect(views).toBeVisible();
  await expect(search).toBeVisible();
  await hide.tap();
  await expect(views).toHaveCount(0);
  const upright = (await years.textContent()) ?? "";
  await page.setViewportSize({ width: 780, height: 360 });
  await expect(years).not.toHaveText(upright);
  await expect(show).toBeInViewport();
  await expect(years).toBeInViewport();

  await page.keyboard.press("/");
  await expect(search).toBeFocused();
});

test("a long name on the card leaves room for its buttons", async ({
  page,
  request,
}) => {
  const name = "Maximilian Bartholomew Longname of the Farthest Mountains";
  await seedPerson(request, name);
  await openNote(page, name);
  await page.getByRole("link", { name: "Timeline" }).tap();
  const card = page.getByRole("complementary", { name: "Selected note" });
  await expectOnScreen(card.getByRole("button", { name: "Close" }));
  const height = (await card.getByTitle(name).boundingBox())?.height ?? 0;
  expect(height).toBeLessThan(30);
});

test("two fingers zoom the timeline", async ({ page, request }) => {
  await seedPerson(request, "Pinch Person");
  await openNote(page, "Pinch Person");
  await page.getByRole("link", { name: "Timeline" }).tap();
  const bar = page.getByRole("link", { name: /^Pinch Person, / });
  await expect(bar).toBeInViewport();
  const width = async () => (await bar.boundingBox())?.width ?? 0;
  const before = await width();
  const touch = await page.context().newCDPSession(page);
  const fingers = (gap: number) => [
    { x: WIDTH / 2 - gap, y: 400, id: 1 },
    { x: WIDTH / 2 + gap, y: 400, id: 2 },
  ];
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: fingers(80),
  });
  for (const gap of [70, 55, 40]) {
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: fingers(gap),
    });
  }
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect.poll(width).toBeLessThan(before * 0.7);
});

test("a new note uses the whole phone, with its buttons in reach", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "+ New" }).tap();
  const form = page.getByRole("form", { name: "New person" });
  await expect(form).toBeVisible();
  await expect(list(page)).toBeHidden();
  await expectOnScreen(form.getByRole("button", { name: "Create" }));
  await form.getByRole("button", { name: "Cancel" }).tap();
  await expect(list(page)).toBeVisible();
});

test("the filter for a period stays at the period, on and off", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await expect(list(page)).toBeVisible();
  await page.getByRole("link", { name: "Timeline" }).tap();
  const axis = page.getByRole("group", { name: "Time axis" });
  const era = axis.getByRole("button", { name: "Edo period" });
  await era.dispatchEvent("click");
  const only = page.getByRole("button", { name: "Only this period" });
  const filters = page.getByRole("list", { name: "Active filters" });
  await only.tap();
  await expect(filters).toHaveText(/Edo period/);
  await expect(era).toBeInViewport();
  await only.tap();
  await expect(filters).toHaveCount(0);
  await expect(era).toBeInViewport();
});
