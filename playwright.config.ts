/**
 * Browser tests: `pnpm test:e2e` (docs/plans/ui-performance.md, Stage 1).
 *
 * - Runs a production build on port 3100 against an isolated, freshly seeded
 *   database (`<name>_e2e`). Your app database and your `pnpm dev` server are
 *   never touched.
 * - Order matters: Playwright starts `webServer` and waits for it to be
 *   ready BEFORE any `globalSetup`, so the database is prepared as the first
 *   step of the server's own command (e2e/prepare-database.ts). The server
 *   can't start before its database exists, and a failed preparation stops
 *   the run at once.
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
    command: `pnpm exec tsx e2e/prepare-database.ts && pnpm build && pnpm exec next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 240_000,
    env: { DATABASE_URL: e2eDatabaseUrl() },
    // Shows the preparation's progress (and the server's output) in the log.
    stdout: "pipe",
    stderr: "pipe",
  },
});
