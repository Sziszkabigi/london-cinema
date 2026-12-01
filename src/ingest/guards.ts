/**
 * Run-level guards (ADR 0003, decisions 7 and 10).
 */
import { eq, ne, sql } from "drizzle-orm";
import type { getDb } from "@/db/client";
import { films, screenings, venueSources, venues } from "@/db/schema";
import { SEED_SOURCE } from "@/domain/sources";

export type Db = ReturnType<typeof getDb>;

/**
 * Any number works as long as it's fixed: PostgreSQL advisory locks are
 * application-defined. This one means "a London Cinema ingest is running".
 */
export const INGEST_LOCK_KEY = 704_202_601;

/**
 * Runs `fn` while holding a session-level advisory lock, so two ingests can
 * never run at once (the scheduled workflow also uses a GitHub Actions
 * concurrency group). Returns `{ acquired: false }` immediately if another
 * ingest holds the lock. The lock lives on one reserved connection, and is
 * released however `fn` ends (PostgreSQL also releases it if the process
 * dies and the connection closes).
 */
export async function withIngestLock<T>(
  db: Db,
  fn: () => Promise<T>,
): Promise<{ acquired: false } | { acquired: true; value: T }> {
  const connection = await db.$client.reserve();
  try {
    const [row] = await connection<{ locked: boolean }[]>`
      select pg_try_advisory_lock(${INGEST_LOCK_KEY}) as locked`;
    if (!row?.locked) return { acquired: false };
    try {
      return { acquired: true, value: await fn() };
    } finally {
      await connection`select pg_advisory_unlock(${INGEST_LOCK_KEY})`;
    }
  } finally {
    connection.release();
  }
}

/**
 * Seed and real data never mix (ADR 0003, decision 10): counts every row
 * that is positively identified as seed data. Ingest refuses to run unless
 * this is 0 (clear it with `pnpm db:seed:clear`, Step 4e).
 */
export async function countSeedRows(db: Db): Promise<number> {
  const count = sql<number>`count(*)::int`;
  const [[s], [m], [v], [f]] = await Promise.all([
    db
      .select({ n: count })
      .from(screenings)
      .where(eq(screenings.source, SEED_SOURCE)),
    db
      .select({ n: count })
      .from(venueSources)
      .where(eq(venueSources.source, SEED_SOURCE)),
    db.select({ n: count }).from(venues).where(eq(venues.origin, "seed")),
    db.select({ n: count }).from(films).where(eq(films.origin, "seed")),
  ]);
  return s.n + m.n + v.n + f.n;
}

/** Rows that came from real ingestion (used by the seed's own guard, Step 4e). */
export async function countIngestedRows(db: Db): Promise<number> {
  const count = sql<number>`count(*)::int`;
  const [[s], [v]] = await Promise.all([
    db
      .select({ n: count })
      .from(screenings)
      .where(ne(screenings.source, SEED_SOURCE)),
    db.select({ n: count }).from(venues).where(eq(venues.origin, "ingest")),
  ]);
  return s.n + v.n;
}
