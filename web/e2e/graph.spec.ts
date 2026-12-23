import { expect, test } from "@playwright/test";
import { openThroughPalette, seedPerson } from "./helpers";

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
  await expect(graph.getByText("E2E Graph Neighbor (person)")).toBeVisible();

  await page.keyboard.press("g");
  await expect(graph).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(
    graph.getByText("E2E Graph Neighbor", { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { level: 2, name: "E2E Graph Neighbor" }),
  ).toBeVisible();

  await graph.getByText("E2E Graph Center (person)").click();
  await expect(
    page.getByRole("heading", { level: 2, name: "E2E Graph Center" }),
  ).toBeVisible();
});
