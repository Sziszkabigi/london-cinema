import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";
import { getServerEnv } from "./src/config/env";

// drizzle-kit doesn't read .env files itself (Next.js does, but drizzle-kit
// isn't part of Next.js). Load .env.local when it exists. In CI or production,
// DATABASE_URL comes from the real environment instead.
if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

export default defineConfig({
  dialect: "postgresql",
  // Where our TypeScript table definitions will live (created in Step 2c).
  schema: "./src/db/schema.ts",
  // Where generated SQL migration files are written. These are committed.
  out: "./drizzle",
  // camelCase in TypeScript → snake_case in the database. Must match the
  // `casing` option in src/db/client.ts.
  casing: "snake_case",
  dbCredentials: {
    url: getServerEnv().DATABASE_URL,
  },
  // Ask for confirmation before statements that could lose data, and print
  // the SQL that will run.
  strict: true,
  verbose: true,
});
