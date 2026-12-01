/**
 * Runs once before the database tests: creates the test database if it
 * doesn't exist, then applies all migrations to it. Never touches the app's
 * own database (see src/db/test-database.ts for the guard).
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { resolveTestDatabaseUrl } from "./test-env";

export default async function setup() {
  const testUrl = resolveTestDatabaseUrl();
  const name = new URL(testUrl).pathname.slice(1);

  // Connect to the server's maintenance database to create ours.
  const admin = new URL(testUrl);
  admin.pathname = "/postgres";
  const adminSql = postgres(admin.toString(), { max: 1, onnotice: () => {} });
  try {
    const [exists] =
      await adminSql`select 1 from pg_database where datname = ${name}`;
    if (!exists) await adminSql.unsafe(`create database "${name}"`);
  } finally {
    await adminSql.end();
  }

  const client = postgres(testUrl, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle({ client, casing: "snake_case" }), {
      migrationsFolder: "drizzle",
    });
  } finally {
    await client.end();
  }
}
