// Takes the pictures of the cards in the docs again: npm run cards -- <address of the app>
import { chromium } from "@playwright/test";
import sharp from "sharp";

const app = process.argv[2] ?? "https://app.ultimatehistory.org";
const NOTES = {
  person: "ZXBMNltBQUl2aw",
  event: "d3U4STx3Q2YkWA",
  period: "czo3L2NtPH1jcQ",
  qa: "Qi0_cVJMdyk8dQ",
  cloze: "eTdtTjdmKGB3XQ",
};
// Periods have the same cards as events, and this one.
const ONLY = { period: ["Name to Related Period"], cloze: ["Cloze 1"] };
const WIDTH = 400;
const MAX_HEIGHT = 700;

const slug = (name) => name.toLowerCase().replaceAll(" ", "-");
const browser = await chromium.launch();

async function shoot(type, id, theme) {
  const page = await browser.newPage({
    viewport: { width: WIDTH, height: MAX_HEIGHT },
    deviceScaleFactor: 2,
  });
  await page.goto(`${app}/api/status`);
  const response = await page.request.get(`${app}/api/notes/${id}/cards`);
  const { css, cards } = await response.json();
  const night = theme === "dark" ? "nightMode" : "";
  for (const card of cards.filter(
    (c) => ONLY[type]?.includes(c.name) ?? true,
  )) {
    for (const side of ["question", "answer"]) {
      await page.setContent(
        `<!doctype html><base href="${app}/"><style>${css}
         body.card{margin:0;padding:16px 18px;font-family:Verdana,"DejaVu Sans",sans-serif;--card:#fff}
         body.nightMode{--card:#2c2c2c;background:var(--card);color:#fcfcfc}
         .long::after{content:"";position:fixed;inset:auto 0 0;height:90px;
           background:linear-gradient(transparent,var(--card))}
         .nightMode a{color:#77ccff}</style>
         <body class="card ${night}">${card[side]}`,
        { waitUntil: "networkidle" },
      );
      const height = await page.evaluate((max) => {
        document.body.classList.toggle(
          "long",
          document.body.offsetHeight > max,
        );
        return document.body.offsetHeight;
      }, MAX_HEIGHT);
      const png = await page.screenshot({
        clip: {
          x: 0,
          y: 0,
          width: WIDTH,
          height: Math.min(height, MAX_HEIGHT),
        },
      });
      await sharp(png)
        .webp({ quality: 85 })
        .toFile(
          `src/assets/docs/cards/${type}-${slug(card.name)}-${side}-${theme}.webp`,
        );
    }
  }
  await page.close();
}

await Promise.all(
  Object.entries(NOTES).flatMap(([type, id]) =>
    ["light", "dark"].map((theme) => shoot(type, id, theme)),
  ),
);
await browser.close();
