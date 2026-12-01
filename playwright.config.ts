/**
 * Browser tests: `pnpm test:e2e` (ADR-free tooling; docs/plans/ui-performance.md,
 * Stage 1).
 *
 * - Runs a production build on port 3100 against an isolated, freshly seeded
 *   database (`<name>_e2e`, see e2e/global-setup.ts). Your app database and
 *   your `pnpm dev` server are never touched.
 * - Locally it uses your installed Google Chrome (no browser download); in CI
 *   it uses Playwright's Chromium (`playwright install chromium`).
 * - Tests use `localhost`, not 127.0.0.1 (see CLAUDE.md).
 */
import { defineConfig, devices } from "@playwright/test";
import { e2eDatabaseUrl } from "./e2e/database";

const PORT = 3100;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : 4,
  reporter: isCI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
    channel: isCI ? undefined : "chrome",
  },
  webServer: {
    command: `pnpm build && pnpm exec next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 240_000,
    env: { DATABASE_URL: e2eDatabaseUrl() },
    stdout: "ignore",
    stderr: "pipe",
  },
});
