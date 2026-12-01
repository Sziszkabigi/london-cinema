/**
 * Cleanup after an ingest run (ADR 0003, decision 13).
 *
 * Deletes only:
 * 1. screenings that **started more than 7 days ago** (never a future one,
 *    never seed data);
 * 2. ingested films with **no screenings left** that the source **hasn't
 *    reported for 90 days** (`films.last_seen_at`).
 *
 * Venues are never deleted. A film that returns to the source later is
 * created again by normal ingestion (with a new slug if its old one was
 * taken meanwhile; see ADR 0003 on URLs).
 *
 * Safeguards:
 * - runs only after a `succeeded` or `partial` run, inside its advisory
 *   lock (the caller guarantees both);
 * - skipped if the clock looks wrong (earlier than the last finished run);
 * - skipped if a rule would delete more than its cap (a sign of a bug);
 * - one transaction: each delete must remove exactly the planned number of
 *   rows, or everything is rolled back;
 * - `apply: false` (and dry runs) only report the counts.
 */
import { and, eq, lt, max, ne, not, sql } from "drizzle-orm";
import { films, ingestRuns, screenings } from "@/db/schema";
import type { Executor } from "@/db/types";
import { SEED_SOURCE } from "@/domain/sources";

export const PAST_SCREENING_RETENTION_DAYS = 7;
export const FILM_UNSEEN_DAYS = 90;
export const MAX_SCREENINGS_PER_CLEANUP = 20_000;
export const MAX_FILMS_PER_CLEANUP = 1_000;
/** Clock skew tolerated before cleanup refuses to trust `now`. */
const CLOCK_TOLERANCE_MS = 5 * 60_000;

const DAY_MS = 86_400_000;

export type CleanupReport = {
  screenings: number;
  films: number;
  /** Why nothing was deleted, if cleanup was skipped. */
  skipped?: string;
  applied: boolean;
};

export async function cleanup(
  db: Executor,
  { now, apply }: { now: Date; apply: boolean },
): Promise<CleanupReport> {
  const screeningCutoff = new Date(
    now.getTime() - PAST_SCREENING_RETENTION_DAYS * DAY_MS,
  );
  const filmCutoff = new Date(now.getTime() - FILM_UNSEEN_DAYS * DAY_MS);

  // Screenings to delete: started before the cutoff, not seed data.
  const oldScreening = and(
    lt(screenings.startsAt, screeningCutoff),
    ne(screenings.source, SEED_SOURCE),
  );
  // Films to delete: ingested, unseen for 90 days, and with no screening
  // that survives this cleanup. (Correlated subquery in WHERE only: there
  // Drizzle qualifies column names; see src/db/seed/clear.ts.)
  const keptScreeningOfFilm = sql`exists (select 1 from ${screenings} where ${screenings.filmId} = ${films.id} and not (${screenings.startsAt} < ${screeningCutoff.toISOString()}::timestamptz and ${screenings.source} <> ${SEED_SOURCE}))`;
  const oldFilm = and(
    eq(films.origin, "ingest"),
    lt(films.lastSeenAt, filmCutoff),
    not(keptScreeningOfFilm),
  );

  return db.transaction(async (tx) => {
    const [last] = await tx
      .select({ at: max(ingestRuns.finishedAt) })
      .from(ingestRuns);
    if (last?.at && now.getTime() < last.at.getTime() - CLOCK_TOLERANCE_MS) {
      return skip(
        `the clock (${now.toISOString()}) is earlier than the last finished run`,
      );
    }

    const count = sql<number>`count(*)::int`;
    const [[s], [f]] = await Promise.all([
      tx.select({ n: count }).from(screenings).where(oldScreening),
      tx.select({ n: count }).from(films).where(oldFilm),
    ]);
    if (s.n > MAX_SCREENINGS_PER_CLEANUP) {
      return skip(
        `${s.n} past screenings exceed the cap of ${MAX_SCREENINGS_PER_CLEANUP}`,
      );
    }
    if (f.n > MAX_FILMS_PER_CLEANUP) {
      return skip(`${f.n} films exceed the cap of ${MAX_FILMS_PER_CLEANUP}`);
    }
    if (!apply) return { screenings: s.n, films: f.n, applied: false };

    const removedScreenings = await tx
      .delete(screenings)
      .where(oldScreening)
      .returning({ id: screenings.id });
    const removedFilms = await tx
      .delete(films)
      .where(oldFilm)
      .returning({ id: films.id });
    if (removedScreenings.length !== s.n || removedFilms.length !== f.n) {
      throw new Error(
        `Cleanup aborted: planned ${s.n} screenings and ${f.n} films, but would delete ${removedScreenings.length} and ${removedFilms.length}. Nothing was changed.`,
      );
    }
    return { screenings: s.n, films: f.n, applied: true };
  });

  function skip(reason: string): CleanupReport {
    return { screenings: 0, films: 0, skipped: reason, applied: false };
  }
}

// Exported for tests that check the boundaries.
export const cutoffs = (now: Date) => ({
  screenings: new Date(now.getTime() - PAST_SCREENING_RETENTION_DAYS * DAY_MS),
  films: new Date(now.getTime() - FILM_UNSEEN_DAYS * DAY_MS),
});
