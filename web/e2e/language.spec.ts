import { expect, test, type Page } from "@playwright/test";
import { openApp, openThroughPalette, seedPerson } from "./helpers";

/** `label` is in the language that the app has now. */
async function choose(page: Page, label: string, value: string): Promise<void> {
  await page
    .getByRole("combobox", { name: label, exact: true })
    .selectOption(value);
}

test("the language is chosen, remembered and set on the page", async ({
  page,
}) => {
  await openApp(page);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await choose(page, "Language", "de");
  await expect(page.getByRole("link", { name: "Zeitleiste" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");

  await page.reload();
  await expect(page.getByRole("link", { name: "Zeitleiste" })).toBeVisible();
  await choose(page, "Sprache", "en");
  await expect(page.getByRole("link", { name: "Timeline" })).toBeVisible();
});

test("a link of a deck opens the app in its language, a choice replaces it", async ({
  page,
}) => {
  await page.goto("/?lang=es");
  await choose(page, "Idioma", "de");
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Sprache" })).toBeVisible();
});

test("an editor corrects only the text in the own language", async ({
  page,
  request,
}) => {
  const { id } = await seedPerson(request, "E2E English Person");
  await openThroughPalette(page, "E2E English Person");
  await choose(page, "Language", "de");
  await page.keyboard.press("Escape");

  const edit = page.getByRole("button", { name: /^Name bearbeiten/ });
  await expect(edit).toHaveCount(1);
  await edit.click();
  const input = page.getByRole("textbox", { name: "Name", exact: true });
  await expect(input).toHaveValue("E2E English Person");
  await input.fill("E2E Deutsche Person");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(
    "E2E Deutsche Person",
  );
  await expect(
    page.getByText("E2E English Person", { exact: true }),
  ).toBeHidden();

  await page.getByRole("button", { name: /^Geburt bearbeiten/ }).click();
  await page.getByRole("textbox", { name: "Geburt" }).fill("3. März 1801");
  await page.keyboard.press("Enter");
  await expect(page.locator("dd", { hasText: "3. März 1801" })).toBeVisible();

  await page.getByRole("button", { name: "Anki-Karten ansehen" }).click();
  const dialog = page.getByRole("dialog", { name: /Deutsche Person/ });
  await expect(dialog).toContainText("Bekannt für → Name");
  await page.keyboard.press("Escape");

  await page.getByLabel("Suchen und filtern").fill("Deutsche Person");
  await expect(page.locator(".note-list a")).toHaveText([
    "E2E Deutsche Person",
  ]);

  const saved = await request.get(`/api/notes/${id}`);
  expect(await saved.json()).toMatchObject({
    name: "E2E English Person",
    date_start: "3 March 1801",
    translations: { de: { texts: { name: "E2E Deutsche Person" } } },
  });
});

test("the header shows the language and changes it without a popup", async ({
  page,
}) => {
  await openApp(page);
  const menu = page.locator("header").getByRole("combobox", {
    name: "Language",
    exact: true,
  });
  await expect(menu.locator("option:checked")).toHaveText("English");
  await expect(menu).toBeInViewport();
});

test("a person adds a note and a relation in Spanish only", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Spanish Friend");
  await page.goto("/?lang=es#/");
  await page.getByRole("button", { name: "+ Nueva" }).click();
  const form = page.getByRole("form");
  await form.getByLabel("Nombre", { exact: true }).fill("E2E Persona Sola");
  await form
    .getByLabel("Nacimiento", { exact: true })
    .fill("3 de mayo de 1801");
  for (const tag of ["UH::Región::Europa", "UH::Época::Siglo_XIX"]) {
    await form.getByRole("combobox").fill(tag);
    await page.keyboard.press("Enter");
  }
  await form.getByRole("button", { name: "Crear", exact: true }).click();
  const title = page.getByRole("heading", { level: 2 });
  await expect(title).toHaveText("E2E Persona Sola");

  const add = page.locator("form", {
    has: page.locator("[data-add-relation]"),
  });
  const target = page.locator("[data-add-relation]");
  const option = page.locator("datalist option[value^='E2E Spanish Friend']");
  await target.fill((await option.first().getAttribute("value")) ?? "");
  await add.getByLabel("Descripción", { exact: true }).fill("amigo");
  await add.getByRole("button").last().click();
  await expect(page.locator("[data-relation]")).toContainText("amigo");

  const id = page.url().split("/").pop() ?? "";
  const saved = await request.get(`/api/notes/${id}`);
  expect(await saved.json()).toMatchObject({
    name: "",
    date_start: "3 May 1801",
    translations: { es: { texts: { name: "E2E Persona Sola" } } },
    outgoing: [{ description: "", translations: { es: "amigo" } }],
  });

  await choose(page, "Idioma", "en");
  await expect(title).toHaveText("E2E Persona Sola");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^To do/ }).click();
  await expect(
    page.getByRole("button", { name: /^No English text/ }),
  ).toBeVisible();
});

test("the translations of a note are closed until an editor opens them", async ({
  page,
  request,
}) => {
  const { id } = await seedPerson(request, "E2E Translated Person");
  await openThroughPalette(page, "E2E Translated Person");
  const section = page.locator("details.translations");
  await expect(section.getByRole("combobox")).toBeHidden();
  await page.getByRole("button", { name: /^To do/ }).click();
  await expect(page.getByText("Missing translation")).toBeHidden();
  await page.keyboard.press("Escape");

  await section.locator("summary").click();
  await expect(section.getByRole("combobox")).toHaveValue("de");
  await expect(section.getByRole("option")).toHaveText([
    "Deutsch",
    "Español",
    "Português",
  ]);
  await section.getByRole("combobox").selectOption("es");
  await expect(section).toContainText("not translated");
  await section.getByRole("button", { name: /^Edit Name \(Español\)/ }).click();
  await page.getByLabel("Name (Español)").fill("E2E Persona");
  await page.keyboard.press("Enter");
  await expect(section).toContainText("E2E Persona");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(
    "E2E Translated Person",
  );

  await page.getByRole("button", { name: /^To do/ }).click();
  await expect(
    page.getByRole("button", { name: /^Missing translation/ }),
  ).toBeVisible();

  await page.goto(`/?lang=es#/note/${id}`);
  await section.locator("summary").click();
  await expect(section.getByRole("combobox")).toHaveValue("en");
  await expect(section.getByRole("option")).toHaveText([
    "Deutsch",
    "English",
    "Português",
  ]);
  await section
    .getByRole("button", { name: /^Editar Nombre \(English\)/ })
    .click();
  await page.getByLabel("Nombre (English)").fill("E2E Corrected Person");
  await page.keyboard.press("Enter");
  await expect(section).toContainText("E2E Corrected Person");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(
    "E2E Persona",
  );
});

test.describe("a Spanish browser on a phone", () => {
  test.use({ locale: "es-MX", viewport: { width: 390, height: 800 } });

  test("gets Spanish, and has the choice in the menu", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Menú" }).click();
    await expect(page.getByRole("combobox", { name: "Idioma" })).toHaveValue(
      "es",
    );
    await page.getByRole("combobox", { name: "Idioma" }).selectOption("en");
    await expect(page.getByRole("button", { name: "Menu" })).toBeVisible();
  });

  test("a visitor reads a whole note in Spanish", async ({ page }) => {
    const beethoven = "/#/note/ZXBMNltBQUl2aw";
    await page.goto((process.env.E2E_HOSTED_URL ?? "") + beethoven);
    const note = page.getByRole("main");
    await expect(note.getByText("compositor alemán")).toBeVisible();
    await expect(note.getByText("26 de marzo de 1827")).toBeVisible();
    await expect(note.getByText("26 March 1827")).toHaveCount(0);

    const height = (role: "button" | "link", name: string) =>
      page.getByRole(role, { name }).evaluate((e) => e.clientHeight);
    expect(await height("link", "Cronología")).toBe(
      await height("button", "Grafo"),
    );
  });

  test("the German app fits a narrow screen", async ({ page }) => {
    await page.goto("/?lang=de");
    await expect(page.getByRole("link", { name: "Zeitleiste" })).toBeVisible();
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(over).toBeLessThanOrEqual(0);
  });
});

test("About leads to the deck of the language", async ({ page }) => {
  for (const [language, about, deck, id] of [
    ["de", "Über", "Zum Stapel", "276109397"],
    ["es", "Acerca de", "Consigue el mazo", "339058990"],
    ["pt", "Acerca", "Obtém o baralho", "427613789"],
  ] as const) {
    await page.goto(`${process.env.E2E_HOSTED_URL ?? ""}/?lang=${language}`);
    await page.getByRole("button", { name: about, exact: true }).click();
    await expect(
      page.getByRole("dialog").getByRole("link", { name: deck }),
    ).toHaveAttribute("href", `https://ankiweb.net/shared/info/${id}`);
  }
});
