// Takes the pictures of the cards in the docs again: npm run cards -- <address of the app> [de|es|pt]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const app = process.argv[2] ?? "https://app.ultimatehistory.org";
const language = process.argv[3];
const folder = `src/assets/docs/${language ? `${language}/` : ""}cards`;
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
  {
    id: "S3I9QVBfZGp1UA",
    card: "Name to Related Person",
    file: "person-related-person",
    sides: ["answer"],
  },
  { id: "TldkUiNwK3lJTQ", card: "Question to Answer", file: "qa" },
  {
    id: NOTES.event,
    card: "Name to Summary",
    file: "event-name-to-summary",
    sides: ["question"],
  },
];
const EXAMPLE = { width: 412, height: 732 };
const WIDTH = 412;
const MAX_HEIGHT = 760;

// The cards use the font of the system. This is the one of Android, on each computer.
const FONT = ["400", "400-italic", "700", "700-italic"]
  .map((style) => {
    const file = import.meta.resolve(`@fontsource/roboto/${style}.css`);
    return readFileSync(fileURLToPath(file), "utf8").replace(
      /url\((\S+?\.woff2)\)/g,
      (_, name) => {
        const data = readFileSync(fileURLToPath(new URL(name, file)), "base64");
        return `url(data:font/woff2;base64,${data})`;
      },
    );
  })
  .join("\n");

const slug = (name) => name.toLowerCase().replaceAll(" ", "-");
const browser = await chromium.launch();

async function open(id, viewport) {
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: 2,
    bypassCSP: true,
  });
  await page.goto(`${app}/api/status`);
  const read = async (query) => {
    const url = `${app}/api/notes/${id}/cards${query}`;
    return (await page.request.get(url)).json();
  };
  const english = await read("");
  if (!language) {
    return { page, ...english };
  }
  // The files have the English names of the cards in each language.
  const { css, cards } = await read(`?language=${language}`);
  return {
    page,
    css,
    cards: cards.map((c, i) => ({ ...c, name: english.cards[i].name })),
  };
}

async function show(page, css, html, theme, extra = "") {
  const night = theme === "dark" ? "nightMode" : "";
  await page.setContent(
    `<!doctype html><base href="${app}/"><style>${FONT}${css}
     body.card{margin:0;padding:16px 18px;--card:#fff}
     body.nightMode{--card:#2c2c2c;background:var(--card);color:#fcfcfc}
     .long::after{content:"";position:fixed;inset:auto 0 0;height:90px;
       background:linear-gradient(transparent,var(--card))}
     ${extra}</style>
     <body class="card ${night}">${html}`,
    { waitUntil: "networkidle" },
  );
  return page.evaluate(async () => {
    await document.fonts.ready;
    if (![...document.fonts].some((font) => font.status === "loaded")) {
      throw new Error("Roboto is not loaded");
    }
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
        .toFile(`${folder}/${type}-${slug(card.name)}-${side}-${theme}.webp`);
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
    const png = await page.screenshot({ omitBackground: true });
    if (language) {
      await sharp(png)
        .webp({ quality: 85 })
        .toFile(`src/assets/home/${language}/${file}-${side}-${theme}.webp`);
    } else {
      const dark = theme === "dark" ? "-dark" : "";
      writeFileSync(
        `../docs/imgs/${file}-${NUMBERS[side]}-${side}${dark}.png`,
        png,
      );
    }
  }
  await page.close();
}

const HOME = ["person-picture-to-name", "person-related-event", "qa"];
const examples = language
  ? EXAMPLES.filter((e) => HOME.includes(e.file))
  : EXAMPLES;
mkdirSync(folder, { recursive: true });
mkdirSync(`src/assets/home/${language ?? ""}`, { recursive: true });

const THEMES = ["light", "dark"];
await Promise.all(
  THEMES.flatMap((theme) => [
    ...Object.entries(NOTES).map(([type, id]) => shoot(type, id, theme)),
    ...examples.map((example) => shootExample(example, theme)),
  ]),
);
await browser.close();
