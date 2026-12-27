// Takes the pictures of the app again: npm run screenshots -- <address of the app>
import { chromium } from "@playwright/test";

const app = process.argv[2] ?? "https://app.ultimatehistory.org";
const BEETHOVEN = "ZXBMNltBQUl2aw";
const NAPOLEON = "enAhWWYkb2xRaQ";
const LINCOLN = "S3I9QVBfZGp1UA";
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
    region: ["Americas", "North"],
    folder: "../docs/imgs",
  },
];

const browser = await chromium.launch();
await Promise.all(
  SHOTS.flatMap((shot) =>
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
      await page.goto(`${app}/#/${shot.route}/${shot.note ?? BEETHOVEN}`);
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
        await page.getByRole("button", { name: /^Tags/ }).click();
        await page
          .getByRole("combobox", { name: "Search tags" })
          .fill(shot.region[1]);
        await page
          .getByRole("option")
          .filter({ hasText: shot.region.join(" › ") })
          .click();
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: "Zoom in" }).click();
        await page.evaluate(() => document.activeElement?.blur());
      }
      await page.waitForTimeout(800);
      await page.screenshot({
        path: `${shot.folder ?? "src/assets"}/${shot.name}-${colorScheme}.png`,
      });
    }),
  ),
);
await browser.close();
