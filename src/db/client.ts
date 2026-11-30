import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getServerEnv } from "@/config/env";
import * as schema from "@/db/schema";

type Database = ReturnType<typeof createDatabase>;

function createDatabase() {
  // postgres.js manages a small pool of connections (default: up to 10).
  const client = postgres(getServerEnv().DATABASE_URL);
  // Drizzle wraps the driver: it builds typed SQL and hands it to postgres.js.
  // `casing` must match drizzle.config.ts (camelCase in TS, snake_case in SQL).
  const db = drizzle({ client, schema, casing: "snake_case" });
  return { client, db };
}

// Keep one connection pool per process. In development, Next.js re-runs
// modules on every code change (hot reload); storing the pool on `globalThis`
// stops each reload from opening a new pool until PostgreSQL runs out of
// connections.
const globalForDb = globalThis as typeof globalThis & {
  __londonCinemaDb?: Database;
};

/**
 * The shared Drizzle database instance.
 *
 * It's created on first use rather than at import time, so importing this
 * module (e.g. during `next build`) doesn't need a database or DATABASE_URL.
 */
export function getDb(): Database["db"] {
  globalForDb.__londonCinemaDb ??= createDatabase();
  return globalForDb.__londonCinemaDb.db;
}

/**
 * Closes the connection pool. Scripts (seed, ingest) must call this when
 * they're done, or Node keeps running because the connections are still open.
 */
export async function closeDb(): Promise<void> {
  const current = globalForDb.__londonCinemaDb;
  globalForDb.__londonCinemaDb = undefined;
  await current?.client.end();
}
