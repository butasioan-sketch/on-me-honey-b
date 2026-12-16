import { randomUUID } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  retries: 1,
  reporter: "list",
  use: {
    baseURL: process.env.BASE_URL || "http://localhost:3000",
    headless: true,
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    // Tests erwarten deutsche UI-Texte (Shop-Standardsprache) — ohne das faellt
    // navigator.language im Testbrowser oft auf en-US, lib/locale.ts detectLocale()
    // wechselt dann auf Englisch und alle deutschen Text-Locators schlagen fehl.
    locale: "de-DE",
    // Geschützte Vercel-Preview: kurzlebiges OIDC-Token als Trusted-Source-Header (nie loggen).
    ...(process.env.E2E_VERCEL_OIDC && process.env.VERCEL_OIDC_TOKEN
      ? {
          extraHTTPHeaders: {
            "x-vercel-trusted-oidc-idp-token": process.env.VERCEL_OIDC_TOKEN,
          },
        }
      : {}),
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chrome", use: { ...devices["Pixel 5"] } },
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        // Firefox needs a display for WebGL on the Linux CI runner.
        headless: !process.env.CI,
      },
    },
  ],
  /* Run your local dev server before starting the tests */
  ...(process.env.BASE_URL
    ? {}
    : {
        webServer: {
          command: "npm run dev",
          env: { KONTO_SECRET: randomUUID(), KONTO_TEST: "1" },
          url: "http://localhost:3000",
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
      }),
});
