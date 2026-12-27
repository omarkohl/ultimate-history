import { expect, test, type Browser } from "@playwright/test";
import { mailAbout } from "./helpers";

const URL = process.env.E2E_HOSTED_URL ?? "";

async function pageOf(browser: Browser, who: "EDITOR" | "GUEST") {
  const context = await browser.newContext();
  await context.addCookies([
    {
      name: "session",
      value: process.env[`E2E_${who}_COOKIE`] ?? "",
      url: URL,
    },
  ]);
  return context.newPage();
}

test("an editor collects edits in a draft and publishes them together", async ({
  page,
  browser,
}) => {
  const editor = await pageOf(browser, "EDITOR");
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
  await expect(
    editor.getByRole("region", { name: "Your changes" }),
  ).toHaveCount(0);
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
  await expect(dialog).toContainText("review branch");
  await expect(draft).toHaveText("Draft");

  await page.reload();
  await expect(page.getByText("a second thought")).toBeVisible();
  await expect(page.getByText("a first thought")).toHaveCount(0);
  await editor.context().close();
});

test("a guest suggests edits and an editor decides about each field", async ({
  page,
  browser,
}) => {
  const guest = await pageOf(browser, "GUEST");
  const editor = await pageOf(browser, "EDITOR");
  const found = await page.request.get(`${URL}/api/notes?q=Andrew Johnson`);
  const [note] = (await found.json()) as { id: string }[];
  const address = `${URL}/#/note/${note?.id ?? ""}`;
  await guest.goto(address);
  await expect(guest.getByRole("button", { name: /^Feedback/ })).toHaveCount(0);
  for (const [name, text] of [
    ["Notes", "a good idea"],
    ["Known for", "a bad idea"],
  ] as const) {
    await guest
      .getByRole("button", { name: new RegExp(`^Edit ${name}`) })
      .click();
    await guest.getByRole("textbox", { name }).fill(text);
    await guest.keyboard.press("Control+Enter");
    await expect(guest.getByRole("textbox", { name })).toHaveCount(0);
  }
  const draft = guest.getByRole("button", { name: /^Draft/ });
  await expect(draft).toHaveText("Draft 2");
  const bar = guest.getByRole("region", { name: "Your changes" });
  await expect(bar).toContainText("2 changes that only you can see");
  await bar.getByRole("button", { name: "Review and send" }).click();
  const mine = guest.getByRole("dialog", { name: "Your draft" });
  await mine.getByRole("textbox").fill("found in a book");
  await mine.getByRole("button", { name: "Send for review" }).click();
  await expect(mine.getByRole("button", { name: "Take back" })).toBeVisible();
  await expect(draft).toHaveText("Draft in review");
  await expect(bar).toHaveCount(0);
  const mail = await mailAbout(page.request, "Suggestion of e2e-guest");
  expect(mail.Text).toContain("found in a book");
  expect(mail.Text).toContain(URL);

  await editor.goto(address);
  await editor.getByRole("button", { name: /^Feedback/ }).click();
  const review = editor.getByRole("region", {
    name: "Suggestion of e2e-guest",
  });
  await expect(review).toContainText("found in a book");
  const decide = review.getByRole("button", { name: /^(Decide|Publish)/ });
  await expect(decide).toBeDisabled();
  await review
    .getByRole("listitem", { name: "Notes" })
    .getByRole("button", { name: "Accept" })
    .click();
  await review
    .getByRole("listitem", { name: "Known for" })
    .getByRole("button", { name: "Reject" })
    .click();
  await review.getByRole("textbox").fill("the second one is wrong");
  await expect(decide).toHaveText("Publish 1, reject 1");
  await decide.click();
  await expect(review).toHaveCount(0);

  await guest.reload();
  await expect(draft).toHaveText("Draft reviewed");
  await bar.getByRole("button", { name: "See the decision" }).click();
  const decision = mine.getByRole("region", {
    name: "Decision of the editors",
  });
  await expect(decision).toContainText("1 published, 1 not accepted");
  await expect(decision).toContainText("the second one is wrong");
  await decision.getByRole("button", { name: "OK" }).click();
  await expect(draft).toHaveText("Draft");
  await page.goto(address);
  await expect(page.getByText("a good idea")).toBeVisible();
  await expect(page.getByText("a bad idea")).toHaveCount(0);
  await guest.context().close();
  await editor.context().close();
});
