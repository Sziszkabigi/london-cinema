import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Resolve the "@/..." import alias from tsconfig.json.
    tsconfigPaths: true,
  },
  test: {
    // Our first tests cover pure logic (data transforms, date helpers),
    // so a plain Node environment is enough. We'll add a browser-like
    // environment (jsdom) only when we start testing React components.
    environment: "node",
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
    // Database tests need Docker; they run separately with `pnpm test:db`.
    exclude: ["src/**/*.db.test.ts", "node_modules/**"],
  },
});
