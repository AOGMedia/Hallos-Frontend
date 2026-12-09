import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests: the real, built website in a real browser, with the
 * backend replaced by an in-memory fake (e2e/support/fake-api.ts).
 *
 *   NEXT_PUBLIC_API_URL=https://api.example.invalid npm run build
 *   npm run test:e2e
 *
 * Every test runs twice: on a laptop-sized screen and on a phone.
 * Don't build in the folder where `npm run dev` is running: build a copy.
 */
const PORT = Number(process.env.E2E_PORT ?? 3220);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  timeout: 45_000,
  expect: { timeout: 8_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 860 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `npm run start -- --port ${PORT}`,
    url: `http://localhost:${PORT}/signin`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
