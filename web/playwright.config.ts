import { defineConfig } from "@playwright/test";

const url = process.env.E2E_URL;

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  fullyParallel: false,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    ...(url === undefined ? {} : { baseURL: url }),
    browserName: "chromium",
    trace: "retain-on-failure",
  },
});
