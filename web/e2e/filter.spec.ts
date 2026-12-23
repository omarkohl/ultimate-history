import { expect, test } from "@playwright/test";
import { openApp, seedPerson } from "./helpers";

const ASIA = "UH::Region::Asia";
const EUROPE = "UH::Region::Europe";
const OLD = "UH::Period::17th_Century";
const NEW = "UH::Period::19th_Century";

test("tags are combined in the menu and the list says what it hides", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Tags One", [NEW, ASIA]);
  await seedPerson(request, "E2E Tags Two", [NEW, EUROPE]);
  await seedPerson(request, "E2E Tags Three", [OLD, NEW, EUROPE]);
  await openApp(page);
  const list = page.getByRole("list", { name: "Notes" });
  const search = page.getByRole("combobox", { name: "Search names and tags" });
  await search.fill("e2e tags");
  await expect(list.getByRole("link")).toHaveCount(3);

  await page.getByRole("button", { name: /^Tags/ }).click();
  const tags = page.getByRole("combobox", { name: "Search tags" });
  await tags.fill("asia");
  await page.keyboard.press("Enter");
  await expect(list.getByRole("link")).toHaveText(["E2E Tags One"]);
  await tags.fill("17th");
  await page.keyboard.press("Enter");
  await expect(list.getByRole("link")).toHaveCount(0);
  await tags.fill("");
  await page.getByRole("option", { name: /^✓?Europe \d/ }).click();
  await expect(list.getByRole("link")).toHaveText(["E2E Tags Three"]);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Choose tags" })).toHaveCount(
    0,
  );
  await expect(page.getByText(/^Filter on: 1 of \d+ shown/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^1 Persons \(1 of/ }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Remove filter 17th Century" })
    .click();
  await expect(list.getByRole("link")).toHaveCount(3);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByText(/^Filter on/)).toHaveCount(0);
  await expect(search).toHaveValue("");
});

test("the search box finds tags too", async ({ page, request }) => {
  await seedPerson(request, "E2E Search Person", [OLD, ASIA]);
  await openApp(page);
  await page.keyboard.press("/");
  await page.keyboard.type("17th cent");
  await expect(
    page.getByRole("listbox", { name: "Matching tags" }),
  ).toBeVisible();
  await page.keyboard.press("Enter");
  const search = page.getByRole("combobox", { name: "Search names and tags" });
  await expect(search).toHaveValue("");
  await expect(page.getByRole("list", { name: "Active filters" })).toHaveText(
    /17th Century/,
  );
  await expect(
    page.getByRole("link", { name: "E2E Search Person" }),
  ).toBeAttached();
  await page.keyboard.press("Backspace");
  await expect(page.getByText(/^Filter on/)).toHaveCount(0);
});
