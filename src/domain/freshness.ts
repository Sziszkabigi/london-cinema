/**
 * Listings freshness (ADR 0003, decision 8).
 *
 * A venue's screenings are shown only while its listings are known to be
 * complete and recent: its last *complete* sync (see `venue_sources`) must be
 * within the last 3 days. A missing, empty, truncated or partially invalid
 * file never counts as complete, so it can't keep stale listings visible.
 *
 * This hides records at read time; it never deletes them.
 *
 * Development seed listings are exempt: they have no source to sync from, so
 * they'd otherwise vanish three days after seeding. The exemption matches
 * the exact source "seed" only, which can't exist alongside real data or in
 * production (see `src/domain/sources.ts`), so real listings get no leeway.
 */
import { SEED_SOURCE } from "./sources";

export const LISTINGS_STALE_AFTER_DAYS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The oldest complete-sync time that still counts as fresh at `now`. */
export function freshnessCutoff(now: Date): Date {
  return new Date(now.getTime() - LISTINGS_STALE_AFTER_DAYS * DAY_MS);
}

/** Whether a venue's listings are fresh, given its last complete sync. */
export function isListingFresh(
  lastCompleteSyncAt: Date | null,
  now: Date,
): boolean {
  return (
    lastCompleteSyncAt !== null &&
    lastCompleteSyncAt.getTime() >= freshnessCutoff(now).getTime()
  );
}

/**
 * Whether a screening from `source` is visible, given that source's last
 * complete sync for the venue. The SQL version in `src/queries` (Step 4d)
 * must match this exactly.
 */
export function isScreeningSourceFresh(
  source: string,
  lastCompleteSyncAt: Date | null,
  now: Date,
): boolean {
  return source === SEED_SOURCE || isListingFresh(lastCompleteSyncAt, now);
}
