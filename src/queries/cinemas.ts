import "server-only";

import { and, asc, eq, gte } from "drizzle-orm";
import { cache } from "react";
import type { VenueDetails, VenueListItem } from "@/domain/venues";
import { getDb } from "@/db/client";
import { screenings, venues } from "@/db/schema";
import { venueSummaryColumns } from "./columns";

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
): Promise<Date | null> {
  const [next] = await getDb()
    .select({ startsAt: screenings.startsAt })
    .from(screenings)
    // Uses screenings_venue_id_starts_at_idx (venue_id, starts_at).
    .where(and(eq(screenings.venueId, venueId), gte(screenings.startsAt, from)))
    .orderBy(asc(screenings.startsAt))
    .limit(1);
  return next?.startsAt ?? null;
}
