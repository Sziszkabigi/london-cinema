/**
 * Prepares the isolated browser-test database before every run. It's the
 * first step of the web server's command in playwright.config.ts
 * (`tsx e2e/prepare-database.ts && build && start`), so the database is
 * ready before the server exists.
 *
 * Why not Playwright's `globalSetup`: Playwright starts the web server and
 * waits for it to respond (200–403) BEFORE running globalSetup. Pages render
 * completely (Stage 1b), so without a database `/` returns 500, and the
 * server never becomes "ready": CI timed out on a fresh database.
 *
 * Steps:
 *
 * 1. derives `<name>_e2e` and checks it's local and really an e2e database;
 * 2. creates it if needed and applies all migrations;
 * 3. refuses to touch it if it holds anything but seed data (a sign the
 *    URL is wrong), and otherwise empties it;
 * 4. fills it with the deterministic development seed;
 * 5. adds the extra test-only data in fixtures.ts (21 test cinemas for the
 *    20-cinema limit).
 *
 * The app's own database is never opened.
 */
import { execFileSync } from "node:child_process";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { assertSafeTestDatabase } from "../src/db/test-database";
import { londonDateOf } from "../src/domain/london-time";
import { e2eDatabaseUrl } from "./database";
import { addFilmsListFixture, addLimitFixture } from "./fixtures";

async function prepareDatabase() {
  const url = e2eDatabaseUrl();
  const name = new URL(url).pathname.slice(1);

  const admin = new URL(url);
  admin.pathname = "/postgres";
  const adminSql = postgres(admin.toString(), { max: 1, onnotice: () => {} });
  try {
    const [exists] =
      await adminSql`select 1 from pg_database where datname = ${name}`;
    if (!exists) await adminSql.unsafe(`create database "${name}"`);
  } finally {
    await adminSql.end();
  }

  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle({ client: sql, casing: "snake_case" }), {
      migrationsFolder: "drizzle",
    });
    // Belt and braces: an e2e database only ever holds seed data.
    const [real] = await sql<{ n: number }[]>`
      select (select count(*) from venues where origin = 'ingest')
           + (select count(*) from films where origin = 'ingest')
           + (select count(*) from screenings where source <> 'seed')
           + (select count(*) from ingest_runs) as n`;
    if (Number(real.n) > 0) {
      throw new Error(
        `Refusing to reset ${name}: it contains real (ingested) data. Browser tests only ever use seed data.`,
      );
    }
    assertSafeTestDatabase(url, "_e2e");
    await sql`truncate venues, venue_sources, films, screenings, ingest_runs restart identity cascade`;
  } finally {
    await sql.end();
  }

  // The normal seed command, pointed at the e2e database only.
  execFileSync("pnpm", ["exec", "tsx", "src/db/seed/index.ts"], {
    env: { ...process.env, DATABASE_URL: url, NODE_ENV: "test" },
    stdio: "inherit",
  });

  // Extra test-only data (fixtures.ts), in this e2e database only.
  const fixtureSql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const today = londonDateOf(new Date());
    await addLimitFixture(fixtureSql, today);
    await addFilmsListFixture(fixtureSql, today);
  } finally {
    await fixtureSql.end();
  }
}

prepareDatabase().catch((error: unknown) => {
  console.error("✗ Preparing the e2e database failed:");
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
