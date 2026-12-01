/**
 * The isolated database for browser tests: `<app database>_e2e` on the same
 * local server (e.g. london_cinema_e2e), never the app's own database with
 * real cinema data. See src/db/test-database.ts for the guard.
 */
import { existsSync } from "node:fs";
import {
  assertSafeTestDatabase,
  testDatabaseUrl,
} from "../src/db/test-database";

export function e2eDatabaseUrl(): string {
  if (!process.env.DATABASE_URL && existsSync(".env.local")) {
    process.loadEnvFile(".env.local");
  }
  const app = process.env.DATABASE_URL;
  if (!app) throw new Error("DATABASE_URL is not set (see .env.example)");
  const url = testDatabaseUrl(app, "_e2e");
  assertSafeTestDatabase(url, "_e2e");
  return url;
}
