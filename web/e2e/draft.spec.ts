import { expect, test, type Browser } from "@playwright/test";

const URL = process.env.E2E_HOSTED_URL ?? "";

async function editorPage(browser: Browser) {
  const context = await browser.newContext();
  await context.addCookies([
    { name: "session", value: process.env.E2E_EDITOR_COOKIE ?? "", url: URL },
  ]);
  return context.newPage();
}

test("an editor collects edits in a draft and publishes them together", async ({
  page,
  browser,
}) => {
  const editor = await editorPage(browser);
  const found = await page.request.get(`${URL}/api/notes?q=Abraham Lincoln`);
  const [note] = (await found.json()) as { id: string }[];
  const address = `${URL}/#/note/${note?.id ?? ""}`;
  await editor.goto(address);
  const draft = editor.getByRole("button", { name: /^Draft/ });
  await expect(draft).toHaveText("Draft");

  for (const [name, text] of [
    ["Notes", "a first thought"],
    ["Known for", "a second thought"],
  ] as const) {
    await editor
      .getByRole("button", { name: new RegExp(`^Edit ${name}`) })
      .click();
    await editor.getByRole("textbox", { name }).fill(text);
    await editor.keyboard.press("Control+Enter");
    await expect(editor.getByRole("textbox", { name })).toHaveCount(0);
  }
  await expect(draft).toHaveText("Draft 2");
  await page.goto(address);
  await expect(
    page.getByRole("heading", { level: 2, name: "Abraham Lincoln" }),
  ).toBeVisible();
  await expect(page.getByText("a first thought")).toHaveCount(0);

  await draft.click();
  const dialog = editor.getByRole("dialog", { name: "Your draft" });
  await dialog
    .getByRole("listitem", { name: "Notes" })
    .getByRole("button", { name: "Discard" })
    .click();
  await expect(draft).toHaveText("Draft 1");
  const change = dialog.getByRole("listitem", { name: "Known for" });
  await expect(change.locator("ins")).toHaveText("a second thought");
  await dialog.getByRole("textbox").fill("a better description");
  await dialog.getByRole("button", { name: "Publish" }).click();
  await expect(dialog).toContainText("Everybody can see your changes now");
  await expect(draft).toHaveText("Draft");

  await page.reload();
  await expect(page.getByText("a second thought")).toBeVisible();
  await expect(page.getByText("a first thought")).toHaveCount(0);
  await editor.context().close();
});
