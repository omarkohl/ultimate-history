// Takes the pictures of the app again: npm run screenshots -- <address of the app> [de|es|pt]
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const app = process.argv[2] ?? "https://app.ultimatehistory.org";
const language = process.argv[3];
const BEETHOVEN = "ZXBMNltBQUl2aw";
const NAPOLEON = "enAhWWYkb2xRaQ";
const LINCOLN = "S3I9QVBfZGp1UA";
// The names in the app: the tag of North America and the controls to choose it.
const UI = {
  en: {
    region: ["Americas", "North"],
    tags: "Tags",
    search: "Search tags",
    zoom: "Zoom in",
  },
  de: {
    region: ["Amerika", "Nordamerika"],
    tags: "Schlagwörter",
    search: "Schlagwörter suchen",
    zoom: "Hineinzoomen",
  },
  es: {
    region: ["América", "América del Norte"],
    tags: "Etiquetas",
    search: "Buscar etiquetas",
    zoom: "Acercar",
  },
  pt: {
    region: ["América", "América do Norte"],
    tags: "Etiquetas",
    search: "Procurar etiquetas",
    zoom: "Ampliar",
  },
};
const ui = UI[language ?? "en"];
const SHOTS = [
  { name: "timeline", width: 1360, height: 850, route: "timeline" },
  { name: "phone", width: 390, height: 700, route: "note" },
  {
    name: "graph",
    width: 1280,
    height: 880,
    route: "note",
    note: NAPOLEON,
    neighbor: /^Ludwig van Beethoven/,
    folder: "../docs/imgs",
    // Only previews.mjs uses it.
    themes: ["light"],
  },
  {
    name: "relations",
    width: 1180,
    height: 830,
    route: "timeline",
    note: LINCOLN,
    region: ui.region,
    folder: `../docs/imgs${language ? `/${language}` : ""}`,
    // The AnkiWeb pages of the other languages show only the light one.
    themes: language ? ["light"] : undefined,
  },
];

// The home page of each language shows the first two, its AnkiWeb page the last.
const shots = language
  ? SHOTS.filter((s) => ["timeline", "phone", "relations"].includes(s.name))
  : SHOTS;
if (language) {
  mkdirSync(`src/assets/home/${language}`, { recursive: true });
  mkdirSync(`../docs/imgs/${language}`, { recursive: true });
}

const browser = await chromium.launch();
await Promise.all(
  shots.flatMap((shot) =>
    (shot.themes ?? ["light", "dark"]).map(async (colorScheme) => {
      const page = await browser.newPage({
        viewport: { width: shot.width, height: shot.height },
        deviceScaleFactor: 2,
        colorScheme,
        reducedMotion: "reduce",
      });
      await page.addInitScript(() => {
        localStorage.setItem(
          "uh-panels",
          JSON.stringify({ graph: 700, closed: ["list"] }),
        );
      });
      await page.goto(
        `${app}/?lang=${language ?? "en"}#/${shot.route}/${shot.note ?? BEETHOVEN}`,
      );
      if (shot.name === "phone") {
        const title = page.getByRole("heading", { level: 2 });
        await title.evaluate((e) => {
          e.scrollIntoView({ block: "start" });
        });
      }
      await page.waitForLoadState("networkidle");
      if (shot.neighbor) {
        await page
          .locator(".graph")
          .getByRole("link", { name: shot.neighbor })
          .hover();
      }
      if (shot.region) {
        await page
          .getByRole("button", { name: new RegExp(`^${ui.tags}`) })
          .click();
        await page
          .getByRole("combobox", { name: ui.search })
          .fill(shot.region[1]);
        await page
          .getByRole("option")
          .filter({ hasText: shot.region.join(" › ") })
          .click();
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: ui.zoom }).click();
        await page.evaluate(() => document.activeElement?.blur());
      }
      await page.waitForTimeout(800);
      const file = `${shot.name}-${colorScheme}`;
      const png = await page.screenshot();
      if (shot.name === "relations") {
        // Lossless keeps the text sharp, at half the size of a PNG.
        await sharp(png)
          .webp({ lossless: true })
          .toFile(`${shot.folder}/${file}.webp`);
      } else if (language) {
        await sharp(png)
          .webp({ quality: 85 })
          .toFile(`src/assets/home/${language}/${file}.webp`);
      } else {
        await sharp(png).toFile(`${shot.folder ?? "src/assets"}/${file}.png`);
      }
    }),
  ),
);
await browser.close();
