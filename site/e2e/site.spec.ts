import { expect, test } from "@playwright/test";

test("leads to the deck, the app and the source code", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "Get the deck" }),
  ).toHaveAttribute("href", "https://ankiweb.net/shared/info/1816180599");
  await expect(
    page.getByRole("link", { name: "Open the app" }),
  ).toHaveAttribute("href", "https://app.ultimatehistory.org");
  await expect(
    page.getByRole("link", { name: "GitHub", exact: true }),
  ).toHaveAttribute("href", "https://github.com/omarkohl/ultimate-history");
});

test("a card shows its answer and turns back", async ({ page }) => {
  await page.goto("/");
  const card = page.getByRole("figure", { name: "Who is this?" });
  const answer = card.getByRole("img", { name: /Abraham Lincoln/ });
  await expect(answer).toHaveCount(0);

  await card.getByRole("button", { name: "Show answer" }).click();
  await expect(answer).toBeVisible();

  await card.getByRole("button", { name: "Show question" }).click();
  await expect(answer).toHaveCount(0);
});

test("without JavaScript the answers are visible", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.goto("/");
  await expect(
    page.getByRole("img", { name: /Abraham Lincoln/ }),
  ).toBeVisible();
  await expect(page.getByRole("button")).toHaveCount(0);
  await page.getByRole("link", { name: "Deutsch" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
});

for (const width of [320, 390, 820, 1440]) {
  for (const path of [
    "/",
    "/docs/",
    "/docs/update-to-0-5/",
    "/docs/topics/",
    "/docs/contribute/",
    "/de/",
    "/de/docs/study/",
    "/es/",
    "/es/docs/topics/",
    "/pt/",
    "/pt/docs/topics/",
  ]) {
    test(`${path} fits a screen of ${String(width)} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBe(0);
    });
  }
}

test("the guide is found from the start page and by search", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Guide" }).click();
  await expect(
    page.getByRole("heading", { name: "Learn with Ultimate History" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("textbox", { name: "Search" }).fill("merge note types");
  await page
    .getByRole("dialog", { name: "Search" })
    .getByRole("link", { name: "From 0.4.0 to 0.5.0" })
    .first()
    .click();
  await expect(page).toHaveURL(/update-to-0-5/);
  await expect(
    page.getByRole("img", { name: /Merge note types is on/ }),
  ).toBeVisible();
});

test("all links between the pages of the site work", async ({ page }) => {
  const seen = new Map<string, Set<string>>();
  const wanted = new Set<string>();
  // The menu of the languages has no links.
  const queue = ["/", "/de/", "/es/", "/pt/"];
  for (let path = queue.pop(); path !== undefined; path = queue.pop()) {
    if (seen.has(path)) {
      continue;
    }
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    const { ids, links } = await page.evaluate(() => ({
      ids: [...document.querySelectorAll("[id]")].map((e) => e.id),
      links: [...document.querySelectorAll("a")]
        .map((a) => new URL(a.href))
        .filter((u) => u.origin === location.origin)
        .map((u) => u.pathname + u.hash),
    }));
    seen.set(path, new Set(ids));
    for (const link of links) {
      wanted.add(link);
      queue.push(link.split("#")[0] ?? "/");
    }
  }
  const broken = [...wanted].filter((link) => {
    const [path = "/", id] = link.split("#");
    return id && !seen.get(path)?.has(decodeURIComponent(id));
  });
  expect(broken).toEqual([]);
  expect([...seen.keys()].filter((p) => p.startsWith("/docs/"))).toHaveLength(
    11,
  );
  for (const language of ["de", "es", "pt"]) {
    expect(
      [...seen.keys()].filter((p) => p.startsWith(`/${language}/docs/`)),
    ).toHaveLength(11);
  }
});

const HOMES = [
  { path: "/", lang: "en", title: "Learn history by its connections" },
  { path: "/de/", lang: "de", title: "Lerne Geschichte in Zusammenhängen" },
  {
    path: "/es/",
    lang: "es",
    title: "Aprende historia a través de sus conexiones",
  },
  {
    path: "/pt/",
    lang: "pt",
    title: "Aprende história através das suas ligações",
  },
];

test("the language is chosen on the start page", async ({ page }) => {
  await page.goto("/");
  for (const name of ["Deutsch", "Português", "Español", "English"]) {
    await page.locator("header select").selectOption(name);
    const home = HOMES.find(
      ({ lang }) =>
        ({ de: "Deutsch", es: "Español", pt: "Português", en: "English" })[
          lang
        ] === name,
    );
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      home?.title ?? "",
    );
    await expect(page.locator("html")).toHaveAttribute(
      "lang",
      home?.lang ?? "",
    );
  }
  await page.goBack();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("combobox", { name: "Idioma" })).toHaveValue(
    "/es/",
  );
});

test("a language leads to its own guide, deck and app", async ({ page }) => {
  await page.goto("/es/");
  await expect(
    page.getByRole("link", { name: "Abrir la app" }),
  ).toHaveAttribute("href", "https://app.ultimatehistory.org/?lang=es");
  await expect(
    page.getByRole("link", { name: /^Napoleón Bonaparte/ }),
  ).toHaveAttribute("href", /\/\?lang=es#\/note\//);

  await expect(
    page.getByRole("link", { name: "Conseguir el mazo" }),
  ).toHaveAttribute("href", "https://ankiweb.net/shared/info/339058990");

  await page.goto("/es/docs/install/");
  await expect(page.getByRole("main")).toContainText(
    "Ultimate_History_ES.apkg",
  );
  await page
    .getByRole("combobox", { name: "Seleccionar idioma" })
    .selectOption("Deutsch");
  await expect(page).toHaveURL(/\/de\/docs\/install\//);
  await expect(page.getByRole("main")).toContainText(
    "Ultimate_History_DE.apkg",
  );
});

for (const [language, id] of [
  ["de", "276109397"],
  ["es", "339058990"],
  ["pt", "427613789"],
]) {
  test(`the ${language} guide gets its deck from AnkiWeb`, async ({ page }) => {
    for (const path of ["install", "update"]) {
      await page.goto(`/${language}/docs/${path}/`);
      await expect(
        page.getByRole("main").getByRole("link", { name: /AnkiWeb/ }),
      ).toHaveAttribute("href", `https://ankiweb.net/shared/info/${id}`);
    }
  });
}

for (const path of ["", "/de", "/es", "/pt"]) {
  test(`${path}/docs/help/ offers support by e-mail`, async ({ page }) => {
    await page.goto(`${path}/docs/help/`);
    await expect(
      page.getByRole("link", { name: "support@ultimatehistory.org" }),
    ).toHaveAttribute("href", "mailto:support@ultimatehistory.org");
  });
}

for (const path of ["/", "/es/", "/de/docs/study/", "/pt/docs/"]) {
  test(`${path} names its other languages for search engines`, async ({
    page,
  }) => {
    await page.goto(path);
    const found = await page
      .locator('link[rel="alternate"][hreflang]')
      .evaluateAll((links) =>
        links.map((l) => [l.getAttribute("hreflang"), l.getAttribute("href")]),
      );
    const rest = path.replace(/^\/(de|es|pt)\//, "/");
    const site = "https://ultimatehistory.org";
    expect(Object.fromEntries(found)).toMatchObject({
      en: site + rest,
      de: `${site}/de${rest}`,
      es: `${site}/es${rest}`,
      pt: `${site}/pt${rest}`,
    });
  });
}

test("a translated page does not lead back to English pages", async ({
  page,
}) => {
  await page.goto("/de/docs/");
  const pages = await page
    .locator("nav a[href^='/de/docs/']")
    .evaluateAll((links) => links.map((l) => l.getAttribute("href") ?? ""));
  for (const german of new Set(pages)) {
    for (const path of ["de", "es", "pt"].map((l) =>
      german.replace("/de/", `/${l}/`),
    )) {
      await page.goto(path);
      const wrong = await page
        .locator("main a[href^='/docs/']:not([href='/docs/install/'])")
        .count();
      expect(wrong, path).toBe(0);
    }
  }
});

for (const path of [
  "/",
  "/docs/",
  "/docs/study/",
  "/de/",
  "/es/docs/",
  "/pt/",
]) {
  test(`${path} has a title, a text and a picture to share`, async ({
    page,
  }) => {
    await page.goto(path);
    const meta = await page.evaluate(() =>
      Object.fromEntries(
        [...document.querySelectorAll("meta")].map((m) => [
          m.getAttribute("property") ?? m.name,
          m.content,
        ]),
      ),
    );
    expect(meta).toMatchObject({
      "og:site_name": "Ultimate History",
      "og:title": expect.stringMatching(/./),
      "og:description": expect.stringMatching(/./),
      "og:url": `https://ultimatehistory.org${path}`,
      "og:image": "https://ultimatehistory.org/preview.png",
      "og:image:alt": expect.stringMatching(/./),
      "og:image:width": "1200",
      "og:image:height": "630",
      "twitter:card": "summary_large_image",
    });
  });
}

// web/index.html of the app names the second one.
for (const picture of ["/preview.png", "/preview-app.png"]) {
  test(`${picture} has the size that the pages say`, async ({ page }) => {
    await page.goto("/");
    const size = await page.evaluate(async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }, picture);
    expect(size).toEqual([1200, 630]);
  });
}
