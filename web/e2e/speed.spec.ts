import { expect, test, type Page } from "@playwright/test";
import { openApp, openThroughPalette, seedPerson } from "./helpers";

const RUNS = 11;
const KEY_BUDGET_MS = 50;
const SAVE_BUDGET_MS = 200;

// Timing runs inside the page, where role locators are not available: CSS hooks on purpose.
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Infinity;
}

async function timeKey(page: Page, key: string): Promise<number> {
  return page.evaluate(async (k) => {
    const link = () => document.querySelector('a[aria-current="true"]');
    const before = link();
    const changed = new Promise<number>((resolve) => {
      const observer = new MutationObserver(() => {
        if (link() !== before) {
          observer.disconnect();
          resolve(performance.now());
        }
      });
      observer.observe(document.body, {
        subtree: true,
        attributes: true,
        childList: true,
      });
    });
    const start = performance.now();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: k }));
    return (await changed) - start;
  }, key);
}

test("list navigation by key stays under the keystroke budget", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Speed Person");
  await openThroughPalette(page, "E2E Speed Person");
  await page.getByRole("link", { name: "E2E Speed Person" }).focus();

  const times: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    times.push(await timeKey(page, i % 2 === 0 ? "k" : "j"));
  }

  console.log(
    `key median ${median(times).toFixed(1)} ms, max ${Math.max(...times).toFixed(1)} ms`,
  );
  expect(median(times)).toBeLessThan(KEY_BUDGET_MS);
});

test("saving a field stays under the round-trip budget", async ({
  page,
  request,
}) => {
  await seedPerson(request, "E2E Save Person");
  await openThroughPalette(page, "E2E Save Person");

  const times: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    await page.getByRole("button", { name: /^Edit Known for:/ }).click();
    await page.getByLabel("Known for").fill(`Speed edit ${String(i)}`);
    const saved = page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const start = { at: 0 };
          window.addEventListener(
            "keydown",
            () => {
              start.at = performance.now();
            },
            { capture: true, once: true },
          );
          const observer = new MutationObserver(() => {
            if (document.querySelector("[data-field='known_for']")) {
              observer.disconnect();
              resolve(performance.now() - start.at);
            }
          });
          observer.observe(document.body, { subtree: true, childList: true });
        }),
    );
    await page.keyboard.press("Control+Enter");
    times.push(await saved);
  }

  console.log(
    `save median ${median(times).toFixed(1)} ms, max ${Math.max(...times).toFixed(1)} ms`,
  );
  expect(median(times)).toBeLessThan(SAVE_BUDGET_MS);
});

test("a zoom step on the time axis stays under the keystroke budget", async ({
  page,
}) => {
  await openApp(page);
  await page.keyboard.press("v");
  const axis = page.getByRole("group", { name: "Time axis" });
  await expect(axis).toBeFocused();

  const times: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    const key = i % 2 === 0 ? "+" : "-";
    times.push(
      await axis.evaluate(async (el, k) => {
        const width = () => el.scrollWidth;
        const before = width();
        const start = performance.now();
        el.dispatchEvent(
          new KeyboardEvent("keydown", { key: k, bubbles: true }),
        );
        while (width() === before) {
          await new Promise(requestAnimationFrame);
        }
        return performance.now() - start;
      }, key),
    );
  }

  console.log(`zoom median ${median(times).toFixed(1)} ms`);
  expect(median(times)).toBeLessThan(KEY_BUDGET_MS);
});
