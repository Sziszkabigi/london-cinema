import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { assertSafeTestDatabase } from "@/db/test-database";

/** Empties every table in the test database (and nowhere else). */
export async function resetDatabase(): Promise<void> {
  assertSafeTestDatabase(process.env.DATABASE_URL ?? "");
  await getDb().execute(
    sql`truncate venues, venue_sources, films, screenings, ingest_runs restart identity cascade`,
  );
}
