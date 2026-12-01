import "server-only";

import { type SQL, sql } from "drizzle-orm";
import { freshnessCutoff } from "@/domain/freshness";
import { SEED_SOURCE } from "@/domain/sources";
import { screenings, venueSources } from "@/db/schema";

/**
 * The staleness rule (ADR 0003, decision 8) as one SQL condition, used by
 * every public query that returns, counts or lists screenings, so pages
 * never disagree. It must match `isScreeningSourceFresh()` exactly:
 *
 * a screening is visible if its source is the development seed, or its
 * venue's mapping for that source had a complete sync since the cutoff
 * (3 days before `now`).
 *
 * It hides; it never deletes.
 *
 * Use it in WHERE clauses only: there Drizzle writes fully qualified column
 * names. In a select list it writes bare names, and the correlated subquery
 * would silently compare venue_sources with itself.
 *
 * The cutoff is passed as an ISO string with an explicit cast: in a raw `sql`
 * template a Date isn't converted by a column type, and would be sent as
 * `Date.toString()` text, which PostgreSQL can't parse.
 */
export function freshScreenings(now: Date): SQL {
  return sql`(${screenings.source} = ${SEED_SOURCE} or exists (
    select 1 from ${venueSources}
    where ${venueSources.venueId} = ${screenings.venueId}
      and ${venueSources.source} = ${screenings.source}
      and ${venueSources.lastCompleteSyncAt} >= ${freshnessCutoff(now).toISOString()}::timestamptz
  ))`;
}
