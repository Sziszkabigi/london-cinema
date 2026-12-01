/**
 * Run-level guards (ADR 0003, decisions 7 and 10).
 */
import type { Db } from "@/db/types";

export type { Db, Executor } from "@/db/types";
export { countIngestedRows, countSeedRows } from "@/db/provenance";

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
