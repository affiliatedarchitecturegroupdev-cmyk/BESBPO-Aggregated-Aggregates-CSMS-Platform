import { defineConfig, devices } from "@playwright/test";

const api = "http://127.0.0.1:8787";
const web = "http://127.0.0.1:4321";
const consoleApp = "http://127.0.0.1:4322";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.02, animations: "disabled" },
  },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    reducedMotion: "reduce",
    storageState: {
      cookies: [
        {
          name: "csms_consent",
          value: encodeURIComponent(JSON.stringify({ analytics: false, marketing: false, version: 1, at: "2026-12-01T00:00:00.000Z" })),
          domain: "127.0.0.1",
          path: "/",
          expires: -1,
          httpOnly: true,
          secure: false,
          sameSite: "Lax",
        },
      ],
      origins: [],
    },
  },
  projects: [
    { name: "customer", testMatch: /customer\.spec\.ts/, use: { ...devices["Desktop Chrome"], baseURL: web } },
    { name: "supplier", testMatch: /supplier\.spec\.ts/, use: { ...devices["Desktop Chrome"], baseURL: web } },
    { name: "pwa", testMatch: /pwa\.spec\.ts/, use: { ...devices["Desktop Chrome"], baseURL: web } },
    { name: "staff", testMatch: /staff\.spec\.ts/, use: { ...devices["Desktop Chrome"], baseURL: consoleApp } },
    {
      name: "system",
      testMatch: /(status|security|decisions)\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], baseURL: web },
    },
    {
      name: "visual",
      testMatch: /visual\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], baseURL: web, viewport: { width: 1440, height: 1000 } },
    },
    {
      name: "accessibility",
      testMatch: /accessibility\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], baseURL: web },
    },
  ],
  webServer: [
    {
      command: "pnpm db:reset && pnpm dev:api",
      url: `${api}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    { command: "pnpm dev:web", url: web, reuseExistingServer: !process.env.CI, timeout: 120_000 },
    { command: "pnpm dev:console", url: `${consoleApp}/login`, reuseExistingServer: !process.env.CI, timeout: 120_000 },
  ],
});
