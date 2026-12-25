import { expect, test } from "@playwright/test";
import {
  PERIOD,
  REGION,
  noteFile,
  openApp,
  openThroughPalette,
  seedPerson,
  spareTags,
} from "./helpers";

test("open a note through the palette, edit a field, see it in the file", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Palette Person");
  await openThroughPalette(page, "E2E Palette Person");

  await page.getByRole("button", { name: /^Edit Known for:/ }).click();
  await page.getByLabel("Known for").fill("Edited in the browser");
  await page.keyboard.press("Control+Enter");

  await expect(
    page.getByRole("button", {
      name: /^Edit Known for: Edited in the browser/,
    }),
  ).toBeVisible();
  await expect
    .poll(() => noteFile("E2E Palette Person"))
    .toContain("Edited in the browser");
});

test("the page title names what is open", async ({ page, request }) => {
  await seedPerson(request, "E2E Title Person");
  await openApp(page);
  await expect(page).toHaveTitle("Ultimate History");
  await openThroughPalette(page, "E2E Title Person");
  await expect(page).toHaveTitle("E2E Title Person – Ultimate History");
  await page.keyboard.press("v");
  await expect(page).toHaveTitle("Timeline – Ultimate History");
  await page.getByRole("link", { name: "Ultimate History" }).click();
  await expect(page).toHaveTitle("Ultimate History");
  await expect(page.getByText("Select a note.")).toBeVisible();
});

test("the name stays in view while the note scrolls", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Sticky Person");
  await openThroughPalette(page, "E2E Sticky Person");
  await page
    .getByRole("button", { name: "Delete note" })
    .scrollIntoViewIfNeeded();
  await expect(
    page.getByRole("heading", { level: 2, name: "E2E Sticky Person" }),
  ).toBeInViewport({ ratio: 1 });
});

test("a stale save shows the conflict inside the open editor", async ({
  page,
  request,
}) => {
  const { id, version } = await seedPerson(request, "E2E Conflict Person");
  await openThroughPalette(page, "E2E Conflict Person");
  await page.getByRole("button", { name: /^Edit Known for:/ }).click();
  await page.getByLabel("Known for").fill("My browser edit");

  const other = await request.patch(`/api/notes/${id}`, {
    data: { version, fields: { known_for: "Edited elsewhere" } },
  });
  expect(other.ok(), await other.text()).toBe(true);
  await page.keyboard.press("Control+Enter");

  await expect(page.getByLabel("Known for")).toHaveAccessibleDescription(
    /changed since it was read/,
  );
  await expect(page.getByLabel("Known for")).toHaveValue("My browser edit");
});

test("a field shows its HTML and is edited as text or as raw HTML", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Markup Person");
  await openThroughPalette(page, "E2E Markup Person");
  const source = page.getByRole("textbox", { name: "Source & license" });
  await page.getByRole("button", { name: /^Edit Source & license/ }).click();
  await source.fill("First line\n[Test page](https://example.org/a_(b).jpg)");
  await page.keyboard.press("Control+Enter");
  await expect(page.getByRole("link", { name: "Test page" })).toHaveAttribute(
    "href",
    "https://example.org/a_(b).jpg",
  );
  await expect
    .poll(() => noteFile("E2E Markup Person"))
    .toContain('First line<br><a href=\\"https://example.org/a_(b).jpg\\">');
  await expect(source).toHaveCount(0);

  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "HTML", exact: true }).click();
  await expect(source).toHaveValue(/^First line<br><a href="https/);
  await source.fill('x <img src="x" onerror="document.title=1"> <u>y</u>');
  await page.keyboard.press("Control+Enter");
  await expect(page.getByText(/<img src="x".* is not allowed/)).toBeVisible();
  await expect(page.locator("dl img")).toHaveCount(0);
  await source.fill("x <b>y</b>");
  await page.keyboard.press("Control+Enter");
  await expect(page.getByText("x y")).toBeVisible();
});

test("a click outside closes a field and keeps the change", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Outside Person");
  await openThroughPalette(page, "E2E Outside Person");
  const heading = page.getByRole("heading", { level: 2 });
  await page.getByText("E2E Outside Person is only a test").click();
  const known = page.getByRole("textbox", { name: "Known for" });
  await expect(known).toBeFocused();
  await heading.click();
  await expect(known).toHaveCount(0);

  await page.getByRole("button", { name: /^Edit Known for/ }).click();
  await known.fill("Saved by a click");
  await page.getByRole("button", { name: /^Edit Notes/ }).click();
  await page.getByRole("textbox", { name: "Notes" }).fill("Saved after it");
  await expect(known).toHaveCount(0);
  await heading.click();
  await expect
    .poll(() => noteFile("E2E Outside Person"))
    .toMatch(/Saved by a click[^]*Saved after it/);

  await page.getByRole("button", { name: /^Edit Birth/ }).click();
  await page.getByRole("textbox", { name: "Birth" }).fill("long ago");
  await page
    .getByRole("list", { name: "Notes" })
    .getByRole("link")
    .first()
    .click();
  await expect(page.getByText(/^Birth was not saved: invalid/)).toBeVisible();
});

test("a picture has a description that can be edited later", async ({
  page,
  request,
}) => {
  const { id } = await seedPerson(request, "E2E Picture Person");
  await openThroughPalette(page, "E2E Picture Person");
  const edit = page.getByRole("button", { name: /^Edit Picture description/ });
  await expect(page.getByText(/^No picture/)).toBeVisible();
  await expect(edit).toHaveCount(0);

  const png = Buffer.from("89504e470d0a1a0a", "hex");
  const upload = await request.post(`/api/notes/${id}/picture`, {
    multipart: { file: { name: "a.png", mimeType: "image/png", buffer: png } },
  });
  expect(upload.ok(), await upload.text()).toBe(true);
  await edit.click();
  await page
    .getByRole("textbox", { name: "Picture description" })
    .fill('A "test" <face>');
  await page.keyboard.press("Enter");
  await expect(page.getByRole("img", { name: 'A "test" <face>' })).toHaveCount(
    1,
  );
  await expect
    .poll(() => noteFile("E2E Picture Person"))
    .toContain('A \\"test\\" <face>');
});

test("two quick tag adds keep both tags", async ({ page, request }) => {
  await seedPerson(request, "E2E Tag Person");
  await openThroughPalette(page, "E2E Tag Person");

  const [first = "", second = ""] = await spareTags(request, 2);
  const input = page.getByLabel("Add tag");
  await input.fill(first);
  await input.press("Enter");
  await input.fill(second);
  await input.press("Enter");

  const tags = page.getByRole("group", { name: "Tags" });
  await expect(tags.getByText(first)).toBeVisible();
  await expect(tags.getByText(second)).toBeVisible();
  await expect
    .poll(() => noteFile("E2E Tag Person"))
    .toMatch(new RegExp(`"${first}"[^]*"${second}"`));
});

test("the delete dialog traps Tab, ignores global keys and the list gets focus", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Delete Person");
  await openThroughPalette(page, "E2E Delete Person");

  await page.getByRole("button", { name: "Delete note" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Confirm delete" });
  await expect(dialog).toBeVisible();

  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Tab");
    await expect(
      dialog.getByRole("button").and(page.locator(":focus")),
    ).toHaveCount(1);
  }
  for (const key of ["n", "j", "?", "Control+k", "2"]) {
    await page.keyboard.press(key);
  }
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { level: 2, name: "E2E Delete Person" }),
  ).toBeVisible();
  await expect(dialog).toBeVisible();

  await dialog.getByRole("button", { name: "Delete" }).click();

  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("list", { name: "Notes" }).getByRole("link").first(),
  ).toBeFocused();
  await expect.poll(() => noteFile("E2E Delete Person")).toBe("");
});

test("u undoes the last change", async ({ page, request }) => {
  await seedPerson(request, "E2E Undo Person");
  await openThroughPalette(page, "E2E Undo Person");
  await page.getByRole("button", { name: /^Edit Known for:/ }).click();
  await page.getByLabel("Known for").fill("Undo me");
  await page.keyboard.press("Control+Enter");
  await expect.poll(() => noteFile("E2E Undo Person")).toContain("Undo me");

  await expect(page.getByLabel("Known for", { exact: true })).toHaveCount(0);
  await page.keyboard.press("u");

  await expect(page.getByText("Undone", { exact: true })).toBeVisible();
  await expect.poll(() => noteFile("E2E Undo Person")).not.toContain("Undo me");
});

test("a question made on the page of a note is related to it", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Asked Person");
  await openThroughPalette(page, "E2E Asked Person");
  await page.getByRole("button", { name: "+ Cloze" }).click();
  await expect(page.getByRole("form", { name: "New cloze" })).toBeVisible();
  await page.getByRole("button", { name: "QA", exact: true }).click();
  const form = page.getByRole("form", { name: "New qa" });
  await expect(form).toContainText("About E2E Asked Person");
  await expect(
    form.getByRole("button", { name: "Persons", exact: true }),
  ).toHaveCount(0);
  await expect(form.getByRole("group", { name: "Tags" })).toContainText(REGION);
  await form.getByLabel("Question").fill("E2E Who is asked?");
  await form.getByLabel("Answer").fill("only a test");
  await form.getByRole("button", { name: "Create" }).click();

  await expect(
    page.getByRole("heading", { level: 2, name: "E2E Asked Person" }),
  ).toBeVisible();
  const cards = page.getByRole("list", { name: "Questions about this note" });
  await cards.getByRole("link", { name: "E2E Who is asked?" }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "E2E Who is asked?" }),
  ).toBeVisible();
});

test("parts of a cloze are hidden with buttons and checked before saving", async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole("button", { name: "+ New" }).click();
  await page.getByRole("button", { name: "Cloze", exact: true }).click();
  const text = page.getByRole("textbox", { name: "Text" });
  await text.fill("E2E capitals:\n- Rome\n- Bonn");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByText(/^Hide at least one part/)).toBeVisible();
  await expect(text).toBeFocused();

  const select = (part: string) =>
    text.evaluate((el: HTMLTextAreaElement, p) => {
      const at = el.value.indexOf(p);
      el.setSelectionRange(at, at + p.length);
    }, part);
  await select("Rome");
  await page.getByRole("button", { name: "New cloze" }).click();
  await expect(text).toBeFocused();
  await select("Bonn");
  await page.keyboard.press("Control+Shift+C");
  await expect(text).toHaveValue(
    "E2E capitals:\n- {{c1::Rome}}\n- {{c2::Bonn}}",
  );
  await text.press("Escape");
});

test("a picture dropped on an event is saved and shown", async ({
  page,
  request,
}) => {
  const created = await request.post("/api/notes", {
    data: {
      type: "event",
      fields: {
        name: "E2E Picture Event",
        summary: "only a test",
        date_start: "1850",
      },
      tags: [PERIOD, REGION],
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  await openThroughPalette(page, "E2E Picture Event");
  await page
    .getByRole("region", { name: "Picture" })
    .locator("input[type=file]")
    .setInputFiles({
      name: "a.png",
      mimeType: "image/png",
      buffer: Buffer.from("89504e470d0a1a0a", "hex"),
    });
  await expect
    .poll(() => noteFile("E2E Picture Event"))
    .toContain("uh_e2e-picture-event.png");
  await expect(
    page.getByRole("button", { name: /^Edit Picture description/ }),
  ).toBeVisible();
});

test("the Anki cards of a note can be clicked through", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Card Person");
  await openThroughPalette(page, "E2E Card Person");
  const preview = page.getByRole("button", { name: "Preview Anki cards" });
  await expect(preview).toBeInViewport({ ratio: 1 });
  await preview.click();
  const dialog = page.getByRole("dialog", {
    name: "Anki cards of E2E Card Person",
  });
  const card = dialog.frameLocator("iframe").locator("body");
  await expect(dialog).toContainText("Card 1 of 3: Known For to Name");
  await expect(card).toContainText("Known for:");
  await expect(card).not.toContainText("Life:");
  await expect(dialog.getByRole("button", { name: "Back" })).toBeDisabled();

  await dialog.getByRole("button", { name: "Show answer" }).click();
  await expect(card).toContainText("Life: 1800 - 1850");
  await dialog.getByRole("button", { name: "Next card" }).click();
  await expect(dialog).toContainText("Card 2 of 3: Name to Dates (question)");
  await page.keyboard.press("ArrowLeft");
  await expect(dialog).toContainText("Card 1 of 3: Known For to Name (answer)");
  for (let i = 0; i < 5; i += 1) {
    await page.keyboard.press("ArrowRight");
  }
  await expect(dialog).toContainText("Card 3 of 3: Name to Known For (answer)");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
