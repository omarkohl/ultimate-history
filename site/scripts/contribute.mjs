// Takes the pictures for "Suggest a change": UH_SESSION=<cookie> npm run contribute -- <address of a new copy> [de|es|pt]
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { de } from "../../web/src/lib/messages/de.ts";
import { en } from "../../web/src/lib/messages/en.ts";
import { es } from "../../web/src/lib/messages/es.ts";
import { pt } from "../../web/src/lib/messages/pt.ts";

const app = process.argv[2];
const session = process.env.UH_SESSION;
if (!app || !session) {
  throw new Error("give the address of the app and UH_SESSION");
}
const LINCOLN = "S3I9QVBfZGp1UA";
const language = process.argv[3] ?? "en";
const messages = { en, de, es, pt }[language];
const folder = `src/assets/docs/${language === "en" ? "" : `${language}/`}app`;
mkdirSync(folder, { recursive: true });
const { text, year, reason } = {
  en: {
    text: "Guided the Union through civil war and issued the Emancipation Proclamation in 1863.",
    year: "Emancipation Proclamation in 1863",
    reason: "Add the year, source: Wikipedia, Emancipation Proclamation",
  },
  de: {
    text: "Führte die Union durch den Bürgerkrieg und erließ 1863 die Emanzipationsproklamation.",
    year: "erließ 1863 die Emanzipationsproklamation",
    reason: "Jahr ergänzt, Quelle: Wikipedia, Emanzipationsproklamation",
  },
  es: {
    text: "Guio a la Unión durante la guerra civil y promulgó la Proclamación de Emancipación en 1863.",
    year: "Proclamación de Emancipación en 1863",
    reason: "Añado el año; fuente: Wikipedia, Proclamación de Emancipación",
  },
  pt: {
    text: "Conduziu a União durante a guerra civil e promulgou a Proclamação de Emancipação em 1863.",
    year: "Proclamação de Emancipação em 1863",
    reason: "Acrescento o ano; fonte: Wikipédia, Proclamação de Emancipação",
  },
}[language];
const notes = messages.fields.notes;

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
      .toFile(`${folder}/${name}-${colorScheme}.webp`);
  };
  await page.goto(`${app}/?lang=${language}#/note/${LINCOLN}`);
  await page
    .getByRole("button", { name: `${messages.editField(notes)}:` })
    .click();
  await page.getByRole("textbox", { name: notes }).fill(text);
  await page.keyboard.press("Control+Enter");
  const send = page.getByRole("button", { name: messages.draft.reviewAndSend });
  await send.waitFor();
  await page.getByText(year).waitFor();
  await page.mouse.move(1, 1);
  await page.waitForTimeout(500);
  await save(page, "contribute-edit");

  await send.click();
  const dialog = page.getByRole("dialog", { name: messages.draft.title });
  await dialog.getByRole("textbox").fill(reason);
  await save(dialog, "contribute-send");
  await dialog.getByRole("button", { name: messages.draft.discard }).click();
  await dialog.getByText(messages.draft.noneGuest).waitFor();
  await context.close();
}
await browser.close();
