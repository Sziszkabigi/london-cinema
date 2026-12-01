/**
 * Prepares the isolated browser-test database before every run:
 *
 * 1. derives `<name>_e2e` and checks it's local and really an e2e database;
 * 2. creates it if needed and applies all migrations;
 * 3. refuses to touch it if it holds anything but seed data (a sign the
 *    URL is wrong), and otherwise empties it;
 * 4. fills it with the deterministic development seed.
 *
 * The app's own database is never opened.
 */
import { execFileSync } from "node:child_process";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { assertSafeTestDatabase } from "../src/db/test-database";
import { e2eDatabaseUrl } from "./database";

export default async function globalSetup() {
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
}
