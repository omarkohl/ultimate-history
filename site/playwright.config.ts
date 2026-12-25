import { defineConfig } from "@playwright/test";

const url = "http://127.0.0.1:4329";

export default defineConfig({
  testDir: "e2e",
  timeout: 20_000,
  reporter: [["list"]],
  use: { baseURL: url, browserName: "chromium" },
  webServer: {
    command: "npx astro preview --host 127.0.0.1 --port 4329 --ignore-lock",
    url,
    // Astro moves the server to the background when an AI agent starts it.
    env: { ASTRO_PREVIEW_BACKGROUND: "1" },
    reuseExistingServer: false,
  },
});
