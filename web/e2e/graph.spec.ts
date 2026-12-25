import { expect, test } from "@playwright/test";
import { dataFile, openThroughPalette, seedPerson } from "./helpers";

test("the graph shows neighbors; keys and clicks navigate", async ({
  page,
  request,
}) => {
  const a = await seedPerson(request, "E2E Graph Center");
  const b = await seedPerson(request, "E2E Graph Neighbor");
  const guidOf = async (id: string) =>
    ((await (await request.get(`/api/notes/${id}`)).json()) as { guid: string })
      .guid;
  const set = await request.post("/api/changesets", {
    data: {
      ops: [
        {
          op: "set_relation",
          source: { guid: await guidOf(a.id) },
          target: { guid: await guidOf(b.id) },
          description: "E2E link",
        },
      ],
    },
  });
  expect(set.ok(), await set.text()).toBe(true);

  await openThroughPalette(page, "E2E Graph Center");
  const graph = page.getByRole("group", { name: "Neighborhood graph" });
  const neighbor = graph.getByRole("link", { name: /^E2E Graph Neighbor/ });
  await expect(neighbor).toBeVisible();
  await expect(
    neighbor.getByTitle("One-way: E2E Graph Center → E2E Graph Neighbor"),
  ).toBeVisible();

  await page.keyboard.press("g");
  await expect(graph).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(neighbor).toBeFocused();
  await expect(graph.getByText("E2E link")).toBeVisible();
  await expect(graph.getByText("One-way")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { level: 2, name: "E2E Graph Neighbor" }),
  ).toBeVisible();

  await graph.getByRole("link", { name: /^E2E Graph Center/ }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "E2E Graph Center" }),
  ).toBeVisible();
});

test("the graph panel can be resized and keeps its width", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Resize Person");
  await openThroughPalette(page, "E2E Resize Person");
  const panel = page.getByRole("complementary", { name: "Graph" });
  const splitter = page.getByRole("separator", { name: "Resize the graph" });
  const width = async () => (await panel.boundingBox())?.width ?? 0;
  const before = await width();

  const box = await splitter.boundingBox();
  const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
  await page.mouse.move(x, 400);
  await page.mouse.down();
  await page.mouse.move(x - 120, 400, { steps: 4 });
  await page.mouse.up();
  await expect.poll(width).toBeCloseTo(before + 120, -1);

  await splitter.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(width).toBeLessThan(before + 110);

  const kept = await width();
  await page.reload();
  await expect.poll(width).toBe(kept);
});

test("a relation can be one-way on purpose", async ({ page, request }) => {
  const a = await seedPerson(request, "E2E Oneway Source");
  const b = await seedPerson(request, "E2E Oneway Target");
  const put = await request.put(`/api/notes/${a.id}/relations/${b.id}`, {
    data: { description: "background only" },
  });
  expect(put.ok(), await put.text()).toBe(true);

  await openThroughPalette(page, "E2E Oneway Target");
  const keep = page.getByRole("button", {
    name: "Keep one-way: E2E Oneway Source",
  });
  const create = page.getByRole("button", {
    name: "Create reverse to E2E Oneway Source",
  });
  await expect(create).toBeVisible();
  await keep.click();
  await expect(keep).toHaveCount(0);
  await expect(create).toHaveCount(0);
  await expect
    .poll(() => dataFile("relation_one_way.csv"))
    .toContain("E2E Oneway Source");

  await page
    .getByRole("button", { name: "Remove the one-way mark: E2E Oneway Source" })
    .click();
  await expect(create).toBeVisible();
  await expect
    .poll(() => dataFile("relation_one_way.csv"))
    .not.toContain("E2E Oneway Source");
});

test("a relation without a reverse offers the same from both notes", async ({
  page,
  request,
}) => {
  const a = await seedPerson(request, "E2E Backlink Source");
  const b = await seedPerson(request, "E2E Backlink Target");
  const put = await request.put(`/api/notes/${a.id}/relations/${b.id}`, {
    data: { description: "taught them" },
  });
  expect(put.ok(), await put.text()).toBe(true);
  const relations = page.getByRole("region", { name: "Relations" });
  const oneWayTitle = relations.getByRole("heading", {
    name: "One-way from other notes",
  });

  await openThroughPalette(page, "E2E Backlink Source");
  await relations
    .getByRole("button", { name: "Keep one-way: E2E Backlink Target" })
    .click();
  await expect
    .poll(() => dataFile("relation_one_way.csv"))
    .toContain("E2E Backlink Source");
  await relations
    .getByRole("button", {
      name: "Remove the one-way mark: E2E Backlink Target",
    })
    .click();
  await expect
    .poll(() => dataFile("relation_one_way.csv"))
    .not.toContain("E2E Backlink Source");
  await expect(oneWayTitle).toHaveCount(0);

  await openThroughPalette(page, "E2E Backlink Target");
  await expect(oneWayTitle).toBeVisible();
  await expect(
    relations.getByRole("button", {
      name: "Create reverse to E2E Backlink Source",
    }),
  ).toBeVisible();

  await openThroughPalette(page, "E2E Backlink Source");
  const create = relations.getByRole("button", {
    name: "Create reverse from E2E Backlink Target",
  });
  await create.click();
  await page.keyboard.press("Escape");
  await create.click();
  await page.keyboard.type("was their pupil");
  await page.keyboard.press("Enter");
  await expect(create).toHaveCount(0);
  await expect(oneWayTitle).toHaveCount(0);
  await expect(
    relations.getByRole("button", { name: "Important: E2E Backlink Target" }),
  ).toBeFocused();
  await expect(
    relations.getByRole("button", {
      name: "Edit description for E2E Backlink Target",
    }),
  ).toHaveText("taught them");
  const back = relations.getByRole("button", {
    name: "Edit description from E2E Backlink Target",
  });
  await expect(back).toHaveText("was their pupil");
  await back.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" in 1820");
  await page.keyboard.press("Enter");
  await expect(back).toHaveText("was their pupil in 1820");
  await expect
    .poll(() => dataFile("relation_extra.csv") + dataFile("person.csv"))
    .toContain("was their pupil in 1820");

  await openThroughPalette(page, "E2E Backlink Target");
  await expect(
    relations.getByRole("button", {
      name: "Edit description for E2E Backlink Source",
    }),
  ).toHaveText("was their pupil in 1820");
  await expect(oneWayTitle).toHaveCount(0);
  await expect(
    relations.getByRole("button", {
      name: "Edit description from E2E Backlink Source",
    }),
  ).toHaveText("taught them");
});

test("the side panels close and open again, also on a narrow screen", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Panel Person");
  await openThroughPalette(page, "E2E Panel Person");
  const list = page.getByRole("list", { name: "Notes" });
  const graph = page.getByRole("group", { name: "Neighborhood graph" });
  const detail = page.getByRole("region", { name: "Detail" });
  const width = async () => (await detail.boundingBox())?.width ?? 0;
  const before = await width();

  await page.getByRole("button", { name: "Hide the list" }).click();
  await expect(list).toHaveCount(0);
  await page.keyboard.press("h");
  await expect(graph).toHaveCount(0);
  await expect.poll(width).toBeGreaterThan(before + 400);
  await page.reload();
  await expect(detail).toContainText("E2E Panel Person");
  await expect(list).toHaveCount(0);

  await page.setViewportSize({ width: 600, height: 900 });
  await expect(detail).toBeInViewport();
  await page.keyboard.press("g");
  await expect(graph).toBeFocused();
  await page.getByRole("link", { name: "Back to the list" }).click();
  await expect(list).toBeVisible();
});
