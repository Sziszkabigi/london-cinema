import "server-only";

import { and, asc, eq, gte, or, sql } from "drizzle-orm";
import { cache } from "react";
import type { VenueDetails, VenueListItem } from "@/domain/venues";
import { getDb } from "@/db/client";
import { freshnessCutoff } from "@/domain/freshness";
import { SEED_SOURCE } from "@/domain/sources";
import { screenings, venueSources, venues } from "@/db/schema";
import { venueSummaryColumns } from "./columns";
import { freshScreenings } from "./freshness";

/** All venues for the Cinemas page (grouping by region happens in the domain). */
export async function listVenues(): Promise<VenueListItem[]> {
  return getDb()
    .select({ ...venueSummaryColumns, address: venues.address })
    .from(venues);
}

/**
 * A venue by its URL slug, or null. Cached per request, so the cinema page
 * and its generateMetadata share one query.
 */
export const getVenueBySlug = cache(
  async (slug: string): Promise<(VenueDetails & { id: number }) | null> => {
    const [venue] = await getDb()
      .select({
        id: venues.id,
        ...venueSummaryColumns,
        address: venues.address,
        latitude: venues.latitude,
        longitude: venues.longitude,
        websiteUrl: venues.websiteUrl,
      })
      .from(venues)
      .where(eq(venues.slug, slug))
      .limit(1);
    return venue ?? null;
  },
);

/**
 * When this venue's next screening at or after `from` starts, or null. Used by
 * the cinema page's empty state to point to the next day with screenings.
 */
export async function getNextScreeningAt(
  venueId: number,
  from: Date,
  now: Date,
): Promise<Date | null> {
  const [next] = await getDb()
    .select({ startsAt: screenings.startsAt })
    .from(screenings)
    // Uses screenings_venue_id_starts_at_idx (venue_id, starts_at).
    .where(
      and(
        eq(screenings.venueId, venueId),
        gte(screenings.startsAt, from),
        freshScreenings(now),
      ),
    )
    .orderBy(asc(screenings.startsAt))
    .limit(1);
  return next?.startsAt ?? null;
}

/**
 * Whether this venue's listings are fresh (ADR 0003, decision 8): it has a
 * development-seed mapping, or a source that completed a sync since the
 * cutoff. When not, its cinema page says listings are temporarily
 * unavailable instead of claiming nothing is on.
 */
export async function hasFreshListings(
  venueId: number,
  now: Date,
): Promise<boolean> {
  const [row] = await getDb()
    .select({ one: sql<number>`1` })
    .from(venueSources)
    .where(
      and(
        eq(venueSources.venueId, venueId),
        or(
          eq(venueSources.source, SEED_SOURCE),
          gte(venueSources.lastCompleteSyncAt, freshnessCutoff(now)),
        ),
      ),
    )
    .limit(1);
  return row !== undefined;
}
