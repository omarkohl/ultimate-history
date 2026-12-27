// Takes the pictures for "Suggest a change": UH_SESSION=<cookie> npm run contribute -- <address of a new copy>
import { chromium } from "@playwright/test";
import sharp from "sharp";

const app = process.argv[2];
const session = process.env.UH_SESSION;
if (!app || !session) {
  throw new Error("give the address of the app and UH_SESSION");
}
const LINCOLN = "S3I9QVBfZGp1UA";
const TEXT =
  "Guided the Union through civil war and issued the Emancipation Proclamation in 1863.";

const browser = await chromium.launch();
for (const colorScheme of ["light", "dark"]) {
  const context = await browser.newContext({
    viewport: { width: 1000, height: 640 },
    deviceScaleFactor: 2,
    colorScheme,
    reducedMotion: "reduce",
  });
  await context.addCookies([{ name: "session", value: session, url: app }]);
  await context.addInitScript(() => {
    localStorage.setItem("uh-panels", JSON.stringify({ closed: ["list"] }));
  });
  const page = await context.newPage();
  const save = async (target, name) => {
    await sharp(await target.screenshot())
      .webp({ quality: 85 })
      .toFile(`src/assets/docs/app/${name}-${colorScheme}.webp`);
  };
  await page.goto(`${app}/#/note/${LINCOLN}`);
  await page.getByRole("button", { name: /^Edit Notes/ }).click();
  await page.getByRole("textbox", { name: "Notes" }).fill(TEXT);
  await page.keyboard.press("Control+Enter");
  const send = page.getByRole("button", { name: "Review and send" });
  await send.waitFor();
  await page.getByText("Emancipation Proclamation in 1863").waitFor();
  await page.mouse.move(1, 1);
  await page.waitForTimeout(500);
  await save(page, "contribute-edit");

  await send.click();
  const dialog = page.getByRole("dialog", { name: "Your draft" });
  await dialog
    .getByRole("textbox")
    .fill("Add the year, source: Wikipedia, Emancipation Proclamation");
  await save(dialog, "contribute-send");
  await dialog.getByRole("button", { name: "Discard" }).click();
  await dialog.getByText("There are no changes").waitFor();
  await context.close();
}
await browser.close();
