import { existsSync } from "node:fs";
import { assertSafeTestDatabase, testDatabaseUrl } from "@/db/test-database";

/** The guarded test database URL, derived from DATABASE_URL (.env.local). */
export function resolveTestDatabaseUrl(): string {
  if (!process.env.DATABASE_URL && existsSync(".env.local")) {
    process.loadEnvFile(".env.local");
  }
  const app = process.env.DATABASE_URL;
  if (!app) throw new Error("DATABASE_URL is not set (see .env.example)");
  const url = testDatabaseUrl(app);
  assertSafeTestDatabase(url);
  return url;
}
