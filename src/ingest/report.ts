/**
 * A read-only summary of the listings in the database, printed after an
 * ingest (and after a dry run, before it's rolled back). It doubles as a set
 * of safety checks: duplicates, stale venues, incomplete venues, seed rows.
 */
import { and, eq, gte, isNull, lt, or, sql } from "drizzle-orm";
import { films, screenings, venueSources, venues } from "@/db/schema";
import type { Executor } from "@/db/types";
import { freshnessCutoff } from "@/domain/freshness";
import { countSeedRows } from "@/db/provenance";
import { SOURCE } from "./sources/clusterflick/transform";

export type ListingsSummary = {
  venues: { total: number; byRegion: Record<string, number> };
  films: { total: number; byIdentity: Record<string, number> };
  screenings: { total: number; future: number; withRuntime: number };
  /** Venues whose last attempt wasn't a complete sync, with the reason. */
  incompleteVenues: { slug: string; reason: string }[];
  /** Venues whose screenings public pages currently hide (stale). */
  staleVenues: string[];
  /** Same venue, film, start time and formats under different identities. */
  possibleDuplicates: number;
  seedRows: number;
};

export async function summariseListings(
  db: Executor,
  now: Date,
): Promise<ListingsSummary> {
  const count = sql<number>`count(*)::int`;

  const regionRows = await db
    .select({ region: venues.area, n: count })
    .from(venues)
    .groupBy(venues.area);
  const identityRows = await db
    .select({
      prefix: sql<string>`split_part(${films.identityKey}, ':', 1)`,
      n: count,
    })
    .from(films)
    .groupBy(sql`1`);
  const [screeningTotals] = await db
    .select({
      total: count,
      future: sql<number>`count(*) filter (where ${screenings.startsAt} >= ${now.toISOString()}::timestamptz)::int`,
      withRuntime: sql<number>`count(${screenings.runtimeMinutes})::int`,
    })
    .from(screenings)
    .where(eq(screenings.source, SOURCE));

  const incomplete = await db
    .select({ slug: venues.slug, reason: venueSources.lastError })
    .from(venueSources)
    .innerJoin(venues, eq(venues.id, venueSources.venueId))
    .where(
      and(
        eq(venueSources.source, SOURCE),
        sql`${venueSources.lastError} is not null`,
      ),
    )
    .orderBy(venues.slug);

  const stale = await db
    .select({ slug: venues.slug })
    .from(venueSources)
    .innerJoin(venues, eq(venues.id, venueSources.venueId))
    .where(
      and(
        eq(venueSources.source, SOURCE),
        or(
          isNull(venueSources.lastCompleteSyncAt),
          lt(venueSources.lastCompleteSyncAt, freshnessCutoff(now)),
        ),
      ),
    )
    .orderBy(venues.slug);

  const [dupes] = await db.select({ n: count }).from(
    db
      .select({ n: count })
      .from(screenings)
      .where(and(eq(screenings.source, SOURCE), gte(screenings.startsAt, now)))
      .groupBy(
        screenings.venueId,
        screenings.filmId,
        screenings.startsAt,
        screenings.formats,
        screenings.audioDescribed,
        screenings.subtitled,
        screenings.hardOfHearing,
        screenings.relaxed,
        screenings.babyFriendly,
      )
      .having(sql`count(*) > 1`)
      .as("groups"),
  );

  return {
    venues: {
      total: regionRows.reduce((n, r) => n + r.n, 0),
      byRegion: Object.fromEntries(
        regionRows.map((r) => [r.region ?? "none", r.n]),
      ),
    },
    films: {
      total: identityRows.reduce((n, r) => n + r.n, 0),
      byIdentity: Object.fromEntries(identityRows.map((r) => [r.prefix, r.n])),
    },
    screenings: screeningTotals,
    incompleteVenues: incomplete.map((r) => ({
      slug: r.slug,
      reason: r.reason ?? "",
    })),
    staleVenues: stale.map((r) => r.slug),
    possibleDuplicates: dupes.n,
    seedRows: await countSeedRows(db),
  };
}
