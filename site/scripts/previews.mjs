// Makes the pictures for shared links: npm run previews
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const TYPES = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  svg: "image/svg+xml",
  woff2: "font/woff2",
};
const data = async (path) => {
  const type = TYPES[path.split(".").at(-1)];
  const url = new URL(`../${path}`, import.meta.url);
  return `data:${type};base64,${(await readFile(url)).toString("base64")}`;
};

const CHAIN = [
  { file: "joseph-haydn.jpg", zoom: 1.3 },
  { file: "ludwig-van-beethoven.jpg", zoom: 1.2 },
  { file: "napoleon-bonaparte.jpg", focus: "50% 6%", zoom: 2.6 },
  { file: "klemens-von-metternich.jpeg", focus: "48% 10%", zoom: 1.9 },
  { file: "otto-von-bismarck.jpg" },
  { file: "wilhelm-ii.jpg" },
];
const faces = await Promise.all(
  CHAIN.map(async ({ file, focus = "50% 20%", zoom = 1 }) => {
    const src = await data(`../src/media/uh_${file}`);
    return `<span><img src="${src}" style="object-position:${focus};
      transform-origin:${focus};scale:${zoom}"></span>`;
  }),
);
const files = "node_modules/@fontsource";
const caslon = await data(
  `${files}/libre-caslon-condensed/files/libre-caslon-condensed-latin-600-normal.woff2`,
);
const instrument = await data(
  `${files}-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2`,
);
const logo = await data("public/favicon.svg");
const graph = await data("../docs/imgs/graph-light.png");

const PREVIEWS = {
  preview: `<h1>Learn history by its connections</h1>
    <p>A free Anki deck of people, events and the links between them</p>
    <div class="chain">${faces.join("")}</div>`,
  "preview-app": `<div class="half"><h1>Explore how history connects</h1>
    <p>People and events on one timeline, with the links between them</p></div>
    <div class="graph"></div>`,
};
const css = `
  @font-face{font-family:Caslon;src:url(${caslon})}
  @font-face{font-family:Instrument;src:url(${instrument});font-weight:400 700}
  *{box-sizing:border-box;margin:0}
  body{width:1200px;height:630px;padding:56px 72px;overflow:hidden;position:relative;
    background:#152c66;color:#e9effd;font:500 32px/1.35 Instrument}
  header{display:flex;align-items:center;gap:16px;font-weight:600}
  header img{width:52px}
  h1{font:600 84px/1 Caslon;margin:52px 0 24px;letter-spacing:-.01em}
  .half{width:440px}
  .chain{position:absolute;inset:auto 72px 60px;display:flex;justify-content:space-between}
  .chain::before{content:"";position:absolute;inset:50% 40px auto;height:6px;
    margin-top:-3px;background:#e0963a}
  .chain span{position:relative;width:160px;height:160px;border-radius:50%;overflow:hidden;
    border:5px solid #5b8def;background:#152c66}
  .chain img{display:block;width:100%;height:100%;object-fit:cover}
  .graph{position:absolute;left:552px;top:44px;width:648px;height:600px;
    border-radius:18px 0 0 0;box-shadow:0 20px 60px #0008;
    background:#fff url(${graph}) -532px -103px/1178px auto no-repeat}`;

const browser = await chromium.launch();
await Promise.all(
  Object.entries(PREVIEWS).map(async ([name, html]) => {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 630 },
    });
    await page.setContent(
      `<!doctype html><style>${css}</style>
       <header><img src="${logo}">Ultimate History</header>${html}`,
    );
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `public/${name}.png` });
  }),
);
await browser.close();
