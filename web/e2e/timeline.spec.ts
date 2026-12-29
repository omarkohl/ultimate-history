import { expect, test, type Locator, type Page } from "@playwright/test";
import { openApp, openThroughPalette, seedPerson } from "./helpers";

const axis = (page: Page) => page.getByRole("group", { name: "Time axis" });
const bar = (page: Page, name: string) =>
  axis(page).getByRole("link", { name: new RegExp(`^${name},`) });

/** The line at the left of the label is the year. */
const clickYear = (page: Page, label: string, right = 1) =>
  page
    .getByRole("group", { name: "All time" })
    .getByText(label, { exact: true })
    .click({ position: { x: right, y: 8 } });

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

test("a click keeps a note selected, Edit opens it", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Pin One");
  await seedPerson(request, "E2E Pin Two");
  await openApp(page);
  await page.getByRole("link", { name: "Timeline" }).click();
  await expect(axis(page)).toBeFocused();
  await page
    .getByRole("combobox", { name: "Search and filter" })
    .fill("e2e pin");
  await expect(axis(page).getByRole("link")).toHaveCount(2);
  const one = bar(page, "E2E Pin One");
  const two = bar(page, "E2E Pin Two");
  const card = page.getByRole("complementary", { name: "Selected note" });

  await one.hover();
  await expect(card).toContainText("E2E Pin One");
  await two.hover();
  await expect(card).toContainText("E2E Pin Two");

  await one.click();
  await two.hover();
  await page.mouse.wheel(0, 50);
  await expect(card).toContainText("E2E Pin One");
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);

  await two.click();
  await card.getByRole("button", { name: "Close" }).click();
  await expect(card).toHaveCount(0);

  await one.click();
  await card.getByRole("link", { name: "Edit" }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "E2E Pin One" }),
  ).toBeVisible();
  await page.goBack();
  await expect(card).toContainText("E2E Pin One");
  await two.dblclick();
  await expect(
    page.getByRole("heading", { level: 2, name: "E2E Pin Two" }),
  ).toBeVisible();
});

test("filters stay after a trip to the editor", async ({ page, request }) => {
  await seedPerson(request, "E2E Filter One");
  await seedPerson(request, "E2E Filter Two");
  // Real data may have no missing reverse relation; then the button is disabled.
  const a = await seedPerson(request, "E2E Gap Source");
  const b = await seedPerson(request, "E2E Gap Target");
  const put = await request.put(`/api/notes/${a.id}/relations/${b.id}`, {
    data: { description: "no reverse" },
  });
  expect(put.ok(), await put.text()).toBe(true);
  await openApp(page);
  await page.getByRole("link", { name: "Timeline" }).click();
  const filter = page.getByRole("combobox", { name: "Search and filter" });
  await expect(axis(page)).toBeFocused();
  await page.keyboard.press("/");
  await expect(filter).toBeFocused();
  await page.keyboard.type("e2e filter");
  await expect(axis(page).getByRole("link")).toHaveCount(2);
  await expect(page.getByText(/^Filter on: 2 of \d+ shown/)).toBeVisible();

  await bar(page, "E2E Filter Two").click();
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "E2E Filter Two" }),
  ).toBeVisible();
  await expect(page.getByText(/^Filter on: 2 of \d+ shown/)).toBeVisible();
  await page.goBack();
  await expect(axis(page).getByRole("link")).toHaveCount(2);
  await expect(bar(page, "E2E Filter Two")).toBeFocused();

  await page.getByRole("button", { name: /^To do/ }).click();
  await page.getByRole("button", { name: /^Missing reverse/ }).click();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(bar(page, "E2E Filter One")).toBeAttached();
});

test("the selected note stays selected in both directions", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Same One");
  await seedPerson(request, "E2E Same Two");
  await openThroughPalette(page, "E2E Same One");
  await page.keyboard.press("v");
  const card = page.getByRole("complementary", { name: "Selected note" });
  await expect(card).toContainText("E2E Same One");
  await page
    .getByRole("combobox", { name: "Search and filter" })
    .fill("e2e same");
  await bar(page, "E2E Same Two").click();
  await expect(card).toContainText("E2E Same Two");
  await page.getByRole("link", { name: "List" }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "E2E Same Two" }),
  ).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Notes" }).locator("[aria-current=true]"),
  ).toHaveText("E2E Same Two");

  await page.getByRole("link", { name: "Timeline" }).click();
  await expect(card).toContainText("E2E Same Two");
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await page.getByRole("link", { name: "List" }).click();
  await expect(page.getByText("Select a note.")).toBeVisible();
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

test("the card scrolls the time axis back to the selected note", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Jump Person");
  await openThroughPalette(page, "E2E Jump Person");
  await page.keyboard.press("v");
  const own = bar(page, "E2E Jump Person");
  await expect(own).toBeInViewport();
  await axis(page).evaluate((el) => {
    el.scrollLeft = 0;
  });
  await expect(own).not.toBeInViewport();
  await page.getByRole("button", { name: "Jump to it" }).click();
  await expect(own).toBeInViewport();
  await expect(own).toBeFocused();
});

test("the strip with all time moves the view and keeps the zoom", async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole("link", { name: "Timeline" }).click();
  await expect(axis(page)).toBeFocused();
  const era = axis(page).getByRole("button", { name: /^Mesozoic/ });
  const edo = axis(page).getByRole("button", { name: /^Edo period/ });
  const width = async () => (await edo.boundingBox())?.width ?? 0;
  const strip = page.getByRole("group", { name: "All time" });
  await clickYear(page, "1800");
  await expect(edo).toBeInViewport();
  const before = await width();
  expect(before).toBeGreaterThan(0);

  await clickYear(page, "100M BCE");
  await expect(era).toBeInViewport();
  const labels = axis(page).getByText(/^(9\d|10\d)(\.\d+)?M BCE$/);
  await expect
    .poll(async () => {
      const boxes = await Promise.all(
        (await labels.all()).map((l) => l.boundingBox()),
      );
      return boxes.some((b) => b !== null && b.x >= 0 && b.x < 1280);
    })
    .toBe(true);
  const box = await strip.boundingBox();
  const [x, y] = [box?.x ?? 0, (box?.y ?? 0) + 18];
  await page.mouse.move(x + (box?.width ?? 0) * 0.5, y);
  await page.mouse.down();
  await expect(era).not.toBeInViewport();
  await page.mouse.move(x + (box?.width ?? 0) * 0.2, y, { steps: 3 });
  await page.mouse.up();
  await expect(era).toBeInViewport();

  await clickYear(page, "1800");
  await expect(edo).toBeInViewport();
  expect(await width()).toBeCloseTo(before, 0);
  await page.getByRole("button", { name: /^Time/ }).click();
  await page.getByRole("option", { name: /^Mesozoic/ }).click();
  await expect(era).toBeInViewport();
});

test("a period can be selected on the timeline and edited", async ({
  page,
  request,
}) => {
  const created = await request.post("/api/notes", {
    data: {
      type: "period",
      fields: {
        name: "E2E Era",
        summary: "An age of tests",
        date_start: "1801",
        date_end: "1899",
        source_license: "https://example.org",
      },
      tags: ["UH::Region::Europe"],
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  await openApp(page);
  await page.getByRole("link", { name: "Timeline" }).click();
  await expect(axis(page)).toBeFocused();
  const era = axis(page).getByRole("button", { name: "E2E Era" });
  await era.click();
  await expect(era).toHaveAttribute("aria-pressed", "true");
  const card = page.getByRole("complementary", { name: "Selected note" });
  await expect(card).toContainText("An age of tests");
  await expect(era).toBeInViewport();
  const filters = page.getByRole("list", { name: "Active filters" });
  await expect(filters).toHaveCount(0);
  const only = card.getByRole("button", { name: "Only this period" });
  await only.click();
  await expect(filters).toHaveText(/E2E Era/);
  await expect(era).toBeInViewport();
  await only.click();
  await expect(filters).toHaveCount(0);
  await expect(card).toContainText("An age of tests");
  await clickYear(page, "4B BCE");
  await expect(era).not.toBeInViewport();
  await card.getByRole("button", { name: "Jump to it" }).click();
  await expect(era).toBeInViewport();
  await card.getByRole("link", { name: "Edit", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "E2E Era", level: 2 }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Choose picture" }),
  ).toBeVisible();
  await page.keyboard.press("5");
  await expect(
    page.getByRole("list", { name: "Notes" }).getByRole("link", {
      name: "E2E Era",
    }),
  ).toBeVisible();
});

test("the card does not move when a click keeps the note", async ({ page }) => {
  const card = page.getByRole("complementary", { name: "Selected note" });
  for (const name of ["Napoleon Bonaparte", "French Revolution"]) {
    await openThroughPalette(page, name);
    await page.keyboard.press("v");
    await expect(bar(page, name)).toBeInViewport();
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);
    await page.mouse.move(2, 2);
    await bar(page, name).hover();
    await expect(card).toContainText(name);
    const places = () =>
      card.evaluate((el) =>
        [el, ...el.querySelectorAll("strong, img, p:not(.hint)")].map((e) => {
          const { x, y, width, height } = e.getBoundingClientRect();
          return [x, y, width, height].map(Math.round);
        }),
      );
    await expect(card.getByText(/^Click the note to keep it/)).toBeVisible();
    await expect(card.getByRole("button")).toHaveCount(0);
    const before = await places();
    await bar(page, name).click();
    await expect(card.getByRole("button", { name: "Close" })).toBeVisible();
    expect(await places()).toEqual(before);
  }
});

test("the card steps to the next and the previous note in time", async ({
  page,
}) => {
  await openThroughPalette(page, "Toumaï");
  await page.keyboard.press("v");
  const card = page.getByRole("complementary", { name: "Selected note" });
  const next = card.getByRole("button", { name: "Next note in time" });
  const previous = card.getByRole("button", { name: "Previous note in time" });
  await expect(previous).toBeDisabled();
  await next.click();
  await expect(card).toContainText("Lucy");
  await expect(bar(page, "Lucy")).toBeInViewport({ ratio: 1 });
  await expect(next).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await previous.click();
  await expect(card).toContainText("Toumaï");
  await expect(bar(page, "Toumaï")).toBeInViewport({ ratio: 1 });
});

test("a click on the strip near a note goes to the note and keeps the zoom", async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole("link", { name: "Timeline" }).click();
  const edo = axis(page).getByRole("button", { name: /^Edo period/ });
  const width = async () => (await edo.boundingBox())?.width ?? 0;
  await clickYear(page, "1800");
  await expect(edo).toBeInViewport();
  const before = await width();
  await clickYear(page, "10M BCE", 14);
  await expect(bar(page, "Toumaï")).toBeInViewport();
  await clickYear(page, "1800");
  await expect(edo).toBeInViewport();
  expect(await width()).toBeCloseTo(before, 0);
});

test("the strip and its buttons are above the filters, the ruler is below", async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole("link", { name: "Timeline" }).click();
  const zoom = page.getByRole("group", { name: "Zoom" });
  const top = async (part: Locator) => (await part.boundingBox())?.y ?? 0;
  const strip = page.getByRole("group", { name: "All time" });
  const filters = page.getByRole("search", { name: "Filters" });
  await expect(axis(page)).toBeFocused();
  expect(await top(strip)).toBeLessThan(await top(filters));
  expect(await top(zoom)).toBeLessThan(await top(filters));
  expect(await top(filters)).toBeLessThan(await top(axis(page)));

  await page.getByRole("button", { name: "Log", exact: true }).click();
  await expect(strip).toBeVisible();
  await page.keyboard.press("v");
  await expect(page.getByRole("list", { name: "Notes" })).toBeVisible();
  await expect(strip).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Ruler" })).toHaveCount(0);
});

test("the strip shows where the notes are that match the filters", async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole("link", { name: "Timeline" }).click();
  const places = page.getByRole("group", { name: "All time" }).locator("i");
  await expect.poll(() => places.count()).toBeGreaterThan(10);
  await page.getByLabel("Search and filter").fill("Toumaï");
  await expect.poll(() => places.count()).toBeLessThan(5);
  expect(await places.count()).toBeGreaterThan(0);
});

test("the window on the strip can be dragged and does not jump when pressed", async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole("link", { name: "Timeline" }).click();
  await expect(axis(page)).toBeFocused();
  await clickYear(page, "1800");
  const edo = axis(page).getByRole("button", { name: /^Edo period/ });
  await expect(edo).toBeInViewport();
  const left = async () => (await edo.boundingBox())?.x ?? 0;
  const before = await left();
  const strip = page.getByRole("group", { name: "All time" });
  const frame = await strip.locator(".tl-frame").boundingBox();
  const x = (frame?.x ?? 0) + (frame?.width ?? 0) * 0.7;
  const y = (frame?.y ?? 0) + 10;
  await page.mouse.move(x, y);
  await page.mouse.down();
  expect(await left()).toBeCloseTo(before, 0);
  await page.mouse.move(x - 12, y, { steps: 4 });
  await expect.poll(left).toBeGreaterThan(before + 50);
  await page.mouse.up();
});

test("the window on the strip never shrinks on the way to the present", async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole("link", { name: "Timeline" }).click();
  await expect(axis(page)).toBeFocused();
  await clickYear(page, "1800");
  const zoomIn = page
    .getByRole("group", { name: "Zoom" })
    .getByRole("button", { name: "Zoom in" });
  const log = page.getByRole("button", { name: "Log", exact: true });
  const widthsToTheEnd = () =>
    axis(page).evaluate(async (el) => {
      const seen: number[] = [];
      const end = el.scrollWidth - el.clientWidth;
      for (let left = Math.max(0, end - 800); left <= end; left += 40) {
        el.scrollLeft = left;
        await new Promise(requestAnimationFrame);
        const frame = document.querySelector(".tl-frame");
        seen.push(Math.round(frame?.getBoundingClientRect().width ?? 0));
      }
      return seen;
    });
  for (const step of [null, zoomIn, log, zoomIn]) {
    await step?.click();
    const widths = await widthsToTheEnd();
    expect(widths.length).toBeGreaterThan(0);
    // One pixel is rounding.
    widths.slice(1).forEach((width, i) => {
      expect(width).toBeGreaterThanOrEqual((widths[i] ?? 0) - 1);
    });
  }
});

test("an edge of the window follows the mouse also at the end of time", async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole("link", { name: "Timeline" }).click();
  await expect(axis(page)).toBeFocused();
  await clickYear(page, "1800");
  await axis(page).evaluate((el) => {
    el.scrollLeft = el.scrollWidth;
  });
  const frame = page
    .getByRole("group", { name: "All time" })
    .locator(".tl-frame");
  const width = async () => (await frame.boundingBox())?.width ?? 0;
  await expect.poll(width).toBeGreaterThan(100);
  const { x, y } = (await frame.boundingBox()) ?? { x: 0, y: 0 };
  await page.mouse.move(x, y + 10);
  await page.mouse.down();
  await page.mouse.move(x - 40, y + 10, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () =>
      Math.abs(((await frame.boundingBox())?.x ?? 0) - (x - 40)),
    )
    .toBeLessThan(3);
});

test("an edge of the window on the strip changes the zoom, the other edge stays", async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole("link", { name: "Timeline" }).click();
  await expect(axis(page)).toBeFocused();
  await clickYear(page, "1800");
  const edo = axis(page).getByRole("button", { name: /^Edo period/ });
  await expect(edo).toBeInViewport();
  const frame = page
    .getByRole("group", { name: "All time" })
    .locator(".tl-frame");
  const width = async () => (await edo.boundingBox())?.width ?? 0;
  const ends = async () => {
    const box = await frame.boundingBox();
    return [box?.x ?? 0, (box?.x ?? 0) + (box?.width ?? 0)] as const;
  };
  const y = ((await frame.boundingBox())?.y ?? 0) + 10;
  const [left, right] = await ends();
  const before = await width();
  await page.mouse.move(left, y);
  await page.mouse.down();
  await page.mouse.move(left - 40, y, { steps: 4 });
  await page.mouse.up();
  await expect.poll(width).toBeLessThan(before * 0.8);
  await expect
    .poll(async () => Math.abs((await ends())[0] - (left - 40)))
    .toBeLessThan(3);
  expect(Math.abs((await ends())[1] - right)).toBeLessThan(3);

  await page.mouse.move(left - 40, y);
  await page.mouse.down();
  await page.mouse.move(left, y, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () => Math.abs((await width()) - before))
    .toBeLessThan(before * 0.1);
});

test("a jump reaches a very old note", async ({ page }) => {
  await openThroughPalette(page, "Toumaï");
  await page.keyboard.press("v");
  await expect(bar(page, "Toumaï")).toBeInViewport();
  await clickYear(page, "1800");
  await expect(bar(page, "Toumaï")).toHaveCount(0);
  await page.getByRole("button", { name: "Jump to it" }).click();
  await expect(bar(page, "Toumaï")).toBeInViewport();
  await expect(bar(page, "Toumaï")).toBeFocused();
});

test("the log scale shows all time, with dots for crowded notes", async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole("link", { name: "Timeline" }).click();
  await expect(axis(page)).toBeFocused();
  const log = page.getByRole("button", { name: "Log", exact: true });
  const eon = axis(page).getByRole("button", { name: /^Proterozoic/ });
  await expect(eon).toHaveCount(0);
  await log.click();
  await expect(log).toHaveAttribute("aria-pressed", "true");
  await expect(eon).toBeInViewport();

  const dots = axis(page).getByRole("button", { name: /^\d+ persons/ });
  const before = await dots.count();
  expect(before).toBeGreaterThan(0);
  await dots.first().hover();
  await expect(dots.first().getByText("Lucy", { exact: true })).toBeVisible();
  const width = () => axis(page).evaluate((el) => el.scrollWidth);
  const fitted = await width();
  await dots.first().click();
  await expect.poll(width).toBeGreaterThan(fitted * 3);
  await expect(axis(page).getByText("Lucy", { exact: true })).toBeInViewport();

  await page.keyboard.press("v");
  await expect(page.getByRole("list", { name: "Notes" })).toBeVisible();
  await page.keyboard.press("v");
  await expect(log).toHaveAttribute("aria-pressed", "true");
  await eon.dispatchEvent("click");
  const card = page.getByRole("complementary", { name: "Selected note" });
  await expect(card).toContainText("Proterozoic");
  await card.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Linear" }).click();
  await expect(eon).toHaveCount(0);
});

test("a type key filters the time axis and the list", async ({ page }) => {
  await openApp(page);
  await page.getByRole("link", { name: "Timeline" }).click();
  await expect(axis(page)).toBeFocused();
  await page.keyboard.press("2");
  const events = page.getByRole("button", { name: /^2 Events/ });
  await expect(events).toHaveAttribute("aria-pressed", "true");
  await expect(
    axis(page).getByRole("heading", { name: /^Persons/ }),
  ).toHaveCount(0);
  await page.keyboard.press("v");
  await expect(page.getByRole("list", { name: "Notes" })).toBeVisible();
  await expect(events).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("2");
  await expect(page.getByText(/^Filter on/)).toHaveCount(0);
});

test("a click or a drag on the years moves the axis and filters nothing", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Years Person");
  await openThroughPalette(page, "E2E Years Person");
  await page.keyboard.press("v");
  const own = bar(page, "E2E Years Person");
  await expect(own).toBeFocused();
  const years = page.getByRole("group", { name: "Years" });
  const row = ((await years.boundingBox())?.y ?? 0) + 14;
  const left = async () => (await own.boundingBox())?.x ?? 0;
  const middle = await axis(page).evaluate((el) => {
    const { x, width } = el.getBoundingClientRect();
    return x + width / 2;
  });

  await page.mouse.click((await left()) + 2, row);
  await expect
    .poll(async () => Math.abs((await left()) - middle))
    .toBeLessThan(10);

  await page.mouse.move(middle, row);
  await page.mouse.down();
  await page.mouse.move(middle - 200, row, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () => Math.abs((await left()) - (middle - 200)))
    .toBeLessThan(10);
  await expect(page.getByRole("list", { name: "Active filters" })).toHaveCount(
    0,
  );
  await expect(own).toHaveClass(/is-active/);
});
