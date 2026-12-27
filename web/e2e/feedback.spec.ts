import { expect, test } from "@playwright/test";
import { mailAbout } from "./helpers";

const URL = process.env.E2E_HOSTED_URL ?? "";

test("a visitor reports a mistake and an editor reads and closes it", async ({
  page,
  browser,
}) => {
  await page.goto(URL);
  await page.keyboard.press("Escape");
  const notes = (await (
    await page.request.get(`${URL}/api/notes?q=Otto von Bismarck&type=person`)
  ).json()) as { id: string }[];
  await page.goto(`${URL}/#/note/${notes[0]?.id ?? ""}`);
  await page.getByRole("button", { name: "Report a mistake" }).click();
  const form = page.getByRole("dialog", { name: "Send feedback" });
  const text = form.getByRole("textbox", { name: /in “Otto von Bismarck”/ });
  await text.fill("The year is <b>wrong</b>");
  await form.getByRole("button", { name: "Privacy" }).click();
  const notice = page.getByRole("dialog", { name: "Privacy" });
  await notice.getByRole("button", { name: "Close" }).click();
  await expect(text).toHaveValue("The year is <b>wrong</b>");
  await form.getByRole("button", { name: "Send" }).click();
  await expect(form).toContainText("Thank you!");
  await form.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("button", { name: /^Feedback/ })).toHaveCount(0);

  const signedIn = await browser.newContext();
  await signedIn.addCookies([
    { name: "session", value: process.env.E2E_EDITOR_COOKIE ?? "", url: URL },
  ]);
  const editor = await signedIn.newPage();
  await editor.goto(URL);
  await editor.getByRole("button", { name: "Feedback 1" }).click();
  const inbox = editor.getByRole("dialog", {
    name: "Feedback and suggestions",
  });
  await expect(inbox.getByText("The year is <b>wrong</b>")).toBeVisible();
  await inbox.getByRole("link", { name: "Otto von Bismarck" }).click();
  await expect(
    editor.getByRole("heading", { level: 2, name: "Otto von Bismarck" }),
  ).toBeVisible();

  await editor.getByRole("button", { name: "Feedback 1" }).click();
  await inbox.getByRole("button", { name: "Done" }).click();
  await expect(inbox).toContainText("Nothing is open.");
  await inbox.getByRole("button", { name: "Close" }).click();
  await expect(
    editor.getByRole("button", { name: "Feedback", exact: true }),
  ).toBeVisible();
  await signedIn.close();
});

test("a visitor comments on one field and leaves a contact", async ({
  page,
  browser,
}) => {
  await page.setExtraHTTPHeaders({ "X-Forwarded-For": "198.51.100.88" });
  const found = await page.request.get(`${URL}/api/notes?q=Franz Schubert`);
  const [note] = (await found.json()) as { id: string }[];
  await page.goto(`${URL}/#/note/${note?.id ?? ""}`);
  await page.getByRole("button", { name: "Comment on Birth" }).click();
  const form = page.getByRole("dialog", { name: "Send feedback" });
  const part = form.getByRole("combobox", { name: "About" });
  await expect(part.getByRole("option", { selected: true })).toHaveText(
    "Birth",
  );
  await form.getByRole("textbox", { name: /in “Franz/ }).fill("wrong month");
  const contact = form.getByRole("textbox", { name: /reach you/ });
  await contact.fill("ann@example.org");
  await form.getByRole("button", { name: "Send" }).click();
  await expect(form).toContainText("Thank you!");
  const mail = await mailAbout(page.request, "Feedback: Franz Schubert");
  expect(mail.From.Address).toBe("app@example.org");
  expect(mail.To.map((to) => to.Address)).toEqual(["editors@example.org"]);
  expect(mail.ReplyTo.map((to) => to.Address)).toEqual(["ann@example.org"]);
  expect(mail.Text).toContain("wrong month");
  expect(mail.Text).toContain(`${URL}/#/note/${note?.id ?? ""}`);
  await page.reload();
  await page.getByRole("button", { name: "Report a mistake" }).click();
  await expect(contact).toHaveValue("ann@example.org");
  await expect(part.getByRole("option", { selected: true })).toHaveText(
    "The whole note",
  );

  const signedIn = await browser.newContext();
  await signedIn.addCookies([
    { name: "session", value: process.env.E2E_EDITOR_COOKIE ?? "", url: URL },
  ]);
  const editor = await signedIn.newPage();
  await editor.goto(URL);
  await editor.getByRole("button", { name: /^Feedback/ }).click();
  const message = editor
    .getByRole("list", { name: "Open messages" })
    .getByRole("listitem")
    .filter({ hasText: "wrong month" });
  await expect(message).toContainText("Franz Schubert, Birth");
  await expect(
    message.getByRole("link", { name: "ann@example.org" }),
  ).toHaveAttribute("href", "mailto:ann@example.org");
  await message.getByRole("button", { name: "Done" }).click();
  await expect(message).toHaveCount(0);
  await signedIn.close();
});

test("an editor filters messages and deletes many at once", async ({
  page,
  browser,
}) => {
  const found = await page.request.get(`${URL}/api/notes?q=Joseph Haydn`);
  const [note] = (await found.json()) as { id: string }[];
  for (const i of [1, 2, 3, 4]) {
    const sent = await page.request.post(`${URL}/api/feedback`, {
      data: { text: `bulk ${String(i)}`, note_id: i < 4 ? note?.id : null },
      headers: { "X-Forwarded-For": `198.51.100.${String(i)}` },
    });
    expect(sent.status()).toBe(204);
  }
  const signedIn = await browser.newContext();
  await signedIn.addCookies([
    { name: "session", value: process.env.E2E_EDITOR_COOKIE ?? "", url: URL },
  ]);
  const editor = await signedIn.newPage();
  await editor.goto(URL);
  await editor.getByRole("button", { name: /^Feedback/ }).click();
  const inbox = editor.getByRole("dialog", { name: /^Feedback and/ });
  const items = inbox
    .getByRole("list", { name: "Open messages" })
    .getByRole("listitem");
  const all = inbox.getByLabel("Select all");
  await inbox.getByLabel("Search the messages").fill("bulk");
  await expect(items).toHaveCount(4);
  await items.nth(3).getByRole("checkbox").check();

  await inbox.getByLabel("Note", { exact: true }).selectOption(note?.id ?? "");
  await expect(items).toHaveCount(3);
  await items.nth(0).getByRole("checkbox").click();
  await items
    .nth(2)
    .getByRole("checkbox")
    .click({ modifiers: ["Shift"] });
  await expect(all).toBeChecked();
  await inbox.getByRole("button", { name: "Delete selected (3)" }).click();
  const confirm = editor.getByRole("alertdialog");
  await expect(confirm).toContainText("Delete 3 messages?");
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(items).toHaveCount(3);
  await inbox.getByRole("button", { name: "Delete selected (3)" }).click();
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(confirm).toHaveCount(0);

  // The message about no note was selected too, but the filter hid it.
  await editor.reload();
  await editor.getByRole("button", { name: /^Feedback/ }).click();
  await expect(items.filter({ hasText: "bulk" })).toHaveText([/bulk 4/]);
  await items
    .filter({ hasText: "bulk 4" })
    .getByRole("button", { name: "Done" })
    .click();
  await signedIn.close();
});

test("a visitor who is too fast keeps the text", async ({ page }) => {
  await page.setExtraHTTPHeaders({ "X-Forwarded-For": "198.51.100.77" });
  const first = await page.request.post(`${URL}/api/feedback`, {
    data: { text: "first" },
    headers: { "X-Forwarded-For": "198.51.100.77" },
  });
  expect(first.status()).toBe(204);
  await page.goto(URL);
  await page.getByRole("button", { name: "About", exact: true }).click();
  await page.getByRole("button", { name: "Tell us" }).click();
  const form = page.getByRole("dialog", { name: "Send feedback" });
  const text = form.getByLabel("Your message");
  await text.fill("second");
  await form.getByRole("button", { name: "Send" }).click();
  await expect(form).toContainText("please wait 10 seconds");
  await expect(text).toHaveValue("second");
});

test("the app tells its version, with a link to what is new", async ({
  page,
  baseURL,
}) => {
  await page.goto(URL);
  await page.getByRole("button", { name: "About", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Version 1.2.3" }),
  ).toHaveAttribute("href", /\/releases\/tag\/app\/v1\.2\.3$/);

  await page.goto(baseURL ?? "");
  await page.getByRole("button", { name: "About", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Development version");
});

test("the privacy notice names the operator", async ({ page }) => {
  await page.goto(URL);
  await page.getByRole("button", { name: "About", exact: true }).click();
  await page
    .getByRole("dialog", { name: "About Ultimate History" })
    .getByRole("button", { name: "Privacy" })
    .click();
  const notice = page.getByRole("dialog", { name: "Privacy" });
  await expect(notice).toContainText("Responsible for this site: E2E Operator");
  await expect(
    notice.getByRole("link", { name: "mail@example.org" }),
  ).toHaveAttribute("href", "mailto:mail@example.org");
  await page.keyboard.press("Escape");
  await expect(notice).toHaveCount(0);
});

test("the local app has no feedback and no privacy notice", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("list", { name: "Notes" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Feedback/ })).toHaveCount(0);
});
