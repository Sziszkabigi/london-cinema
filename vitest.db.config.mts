import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Database integration tests: `pnpm test:db`. They need the local Docker
 * database (`pnpm db:up`) and run against a separate, automatically created
 * and migrated `<name>_test` database, never the app's own.
 */
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      "server-only": fileURLToPath(
        new URL("./src/test/server-only-stub.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.db.test.ts"],
    globalSetup: ["./src/test/db-global-setup.ts"],
    setupFiles: ["./src/test/db-env.ts"],
    // One shared database: run test files one at a time.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
