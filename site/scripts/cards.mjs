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
// The home page, the README and the AnkiWeb page show these, all with the same size.
const EXAMPLES = [
  {
    id: "S3I9QVBfZGp1UA",
    card: "Picture to Name",
    file: "person-picture-to-name",
  },
  {
    id: "dGc4LFMyREpRKw",
    card: "Name to Related Event",
    file: "person-related-event",
  },
  { id: "TldkUiNwK3lJTQ", card: "Question to Answer", file: "qa" },
  {
    id: NOTES.event,
    card: "Name to Summary",
    file: "event-name-to-summary",
    sides: ["question"],
  },
];
const EXAMPLE = { width: 440, height: 740 };
const FONT = '"Noto Sans",Verdana,sans-serif';
const WIDTH = 400;
const MAX_HEIGHT = 700;

const slug = (name) => name.toLowerCase().replaceAll(" ", "-");
const browser = await chromium.launch();

async function open(id, viewport) {
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: 2,
  });
  await page.goto(`${app}/api/status`);
  const response = await page.request.get(`${app}/api/notes/${id}/cards`);
  return { page, ...(await response.json()) };
}

async function show(page, css, html, theme, extra = "") {
  const night = theme === "dark" ? "nightMode" : "";
  await page.setContent(
    `<!doctype html><base href="${app}/"><style>${css}
     body.card{margin:0;padding:16px 18px;font-family:${FONT};--card:#fff}
     body.nightMode{--card:#2c2c2c;background:var(--card);color:#fcfcfc}
     .long::after{content:"";position:fixed;inset:auto 0 0;height:90px;
       background:linear-gradient(transparent,var(--card))}
     .nightMode a{color:#77ccff}${extra}</style>
     <body class="card ${night}">${html}`,
    { waitUntil: "networkidle" },
  );
  return page.evaluate(() => {
    const height = document.body.offsetHeight;
    document.body.classList.toggle("long", height > window.innerHeight);
    return height;
  });
}

async function shoot(type, id, theme) {
  const { page, css, cards } = await open(id, {
    width: WIDTH,
    height: MAX_HEIGHT,
  });
  for (const card of cards.filter(
    (c) => ONLY[type]?.includes(c.name) ?? true,
  )) {
    for (const side of ["question", "answer"]) {
      const height = await show(page, css, card[side], theme);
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

const NUMBERS = { question: "01", answer: "02" };

async function shootExample(example, theme) {
  const { id, card: name, file, sides = ["question", "answer"] } = example;
  const { page, css, cards } = await open(id, EXAMPLE);
  const card = cards.find((c) => c.name === name);
  if (!card) {
    throw new Error(`no card ${name} of note ${id}`);
  }
  const line = theme === "dark" ? "#555" : "#d0d4da";
  const frame = `html{background:transparent}
    body.card,body.nightMode{background:none}
    body::before{content:"";position:fixed;inset:0;z-index:-1;
      background:var(--card);border-radius:14px}
    html::after{content:"";position:fixed;inset:0;
      border:1px solid ${line};border-radius:14px}
    .long::after{border-radius:0 0 14px 14px}`;
  for (const side of sides) {
    await show(page, css, card[side], theme, frame);
    await page.screenshot({
      path: `../docs/imgs/${file}-${NUMBERS[side]}-${side}${theme === "dark" ? "-dark" : ""}.png`,
      omitBackground: true,
    });
  }
  await page.close();
}

const THEMES = ["light", "dark"];
await Promise.all(
  THEMES.flatMap((theme) => [
    ...Object.entries(NOTES).map(([type, id]) => shoot(type, id, theme)),
    ...EXAMPLES.map((example) => shootExample(example, theme)),
  ]),
);
await browser.close();
