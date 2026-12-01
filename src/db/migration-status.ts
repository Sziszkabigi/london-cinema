/**
 * Whether the database has every migration in `drizzle/` applied. Ingest
 * refuses to run otherwise: migrations are applied deliberately (never by a
 * scheduled job), and importing into an older schema could fail halfway.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import type { Executor } from "./types";

export async function pendingMigrations(
  db: Executor,
  migrationsFolder = "drizzle",
): Promise<string[]> {
  const journal = JSON.parse(
    await readFile(join(migrationsFolder, "meta", "_journal.json"), "utf8"),
  ) as { entries: { idx: number; tag: string }[] };
  let applied = 0;
  try {
    const rows = await db.execute<{ n: number }>(
      sql`select count(*)::int as n from drizzle.__drizzle_migrations`,
    );
    applied = Number(rows[0]?.n ?? 0);
  } catch {
    applied = 0; // no migrations table yet
  }
  return journal.entries
    .slice()
    .sort((a, b) => a.idx - b.idx)
    .slice(applied)
    .map((e) => e.tag);
}
