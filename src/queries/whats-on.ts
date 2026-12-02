// Fails the build if this module is ever imported into a Client Component,
// so database code can never end up in the browser bundle.
import "server-only";

import {
  and,
  arrayContains,
  asc,
  count,
  eq,
  gte,
  ilike,
  inArray,
  lt,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { cache } from "react";
import { formatLabel } from "@/domain/formats";
import type {
  CinemaOption,
  ListingFilterOptions,
  ListingFilters,
} from "@/domain/listing-filters";
import { type FilmListing, groupFilmListings } from "@/domain/listings";
import {
  isRegionId,
  REGION_IDS,
  type RegionId,
  regionLabel,
} from "@/domain/regions";
import { screeningWindow } from "@/domain/time-of-day";
import { getDb } from "@/db/client";
import { films, screenings, venues } from "@/db/schema";
import {
  filmSummaryColumns,
  showtimeColumns,
  venueSummaryColumns,
} from "./columns";
import { escapeLikePattern } from "./escape-like";
import { freshScreenings } from "./freshness";

/**
 * Film listings for one London day, matching the filters, grouped film →
 * cinema → showtimes. Used by What's on and by cinema pages
 * (`cinemas: [slug]`). Screenings that have already started are excluded,
 * and the freshness rule applies.
 *
 * Filter logic: **OR within a filter, AND between filters.**
 * - areas: the venue is in any of the selected regions;
 * - cinemas: the venue is any of the selected cinemas;
 * - format, time of day and search narrow further.
 *
 * Selections should be reconciled first (`reconcileSelections`), so the
 * selected cinemas lie within the selected areas. Even unreconciled, the AND
 * makes the result consistent (cinemas outside the areas match nothing).
 *
 * Each row is one screening joined to exactly one film and one venue, so
 * there are no duplicates, and counts are counts of screenings.
 *
 * `now` is a parameter (not read inside) so callers and tests control "now".
 */
export async function getWhatsOn(
  filters: ListingFilters,
  now: Date,
): Promise<FilmListing[]> {
  const window = screeningWindow({
    date: filters.date,
    timeOfDay: filters.time,
    now,
  });
  if (!window) return [];

  // The time range comes first: it's the selective, indexed condition
  // (screenings_starts_at_idx).
  const conditions: SQL[] = [
    gte(screenings.startsAt, window.from),
    lt(screenings.startsAt, window.to),
    freshScreenings(now),
  ];
  // Search matches the film title OR the cinema name: "dune" finds the film
  // everywhere, "prince charles" finds everything at that cinema.
  if (filters.q) {
    const pattern = `%${escapeLikePattern(filters.q)}%`;
    const matches = or(
      ilike(films.title, pattern),
      ilike(venues.name, pattern),
    );
    if (matches) conditions.push(matches);
  }
  if (filters.areas.length > 0) {
    conditions.push(inArray(venues.area, filters.areas));
  }
  if (filters.cinemas.length > 0) {
    conditions.push(inArray(venues.slug, filters.cinemas));
  }
  // formats @> '{imax}': the screening's formats array contains this format.
  if (filters.format) {
    conditions.push(arrayContains(screenings.formats, [filters.format]));
  }

  // One query: each row is one screening with its film and venue. Selecting
  // nested objects makes Drizzle return them in the ShowtimeRow shape.
  const rows = await getDb()
    .select({
      film: filmSummaryColumns,
      venue: venueSummaryColumns,
      showtime: showtimeColumns,
    })
    .from(screenings)
    .innerJoin(films, eq(films.id, screenings.filmId))
    .innerJoin(venues, eq(venues.id, screenings.venueId))
    .where(and(...conditions))
    .orderBy(asc(screenings.startsAt));

  return groupFilmListings(rows);
}

/** A venue's name and region, for chips and `reconcileSelections`. */
export type VenueDirectoryEntry = { name: string; region: RegionId | null };

/**
 * Every venue's name and region, by slug. Cached per request. Unknown
 * stored region values count as no region.
 */
export const getVenueDirectory = cache(
  async (): Promise<Map<string, VenueDirectoryEntry>> => {
    const rows = await getDb()
      .select({ slug: venues.slug, name: venues.name, area: venues.area })
      .from(venues);
    return new Map(
      rows.map((r) => [
        r.slug,
        {
          name: r.name,
          region: r.area && isRegionId(r.area) ? r.area : null,
        },
      ]),
    );
  },
);

/**
 * Every venue's region, for `reconcileSelections` (dropping unknown cinemas
 * and cinemas outside the selected areas). From the cached directory.
 */
export async function getVenueRegions(): Promise<Map<string, RegionId | null>> {
  const directory = await getVenueDirectory();
  return new Map([...directory].map(([slug, v]) => [slug, v.region]));
}

/**
 * Choices for the filter controls on the chosen day:
 *
 * - **areas:** every region, with whether it has screenings that day;
 * - **cinemas:** every cinema, sorted by name, with region, neighbourhood
 *   and whether it has screenings that day. The Cinema filter offers those
 *   **in the selected areas** (`cinemaChoices` in listing-filters.ts), so
 *   the browser can re-filter instantly while areas are being changed;
 * - **formats:** those with screenings that day, plus the selected one.
 *
 * Not narrowed by the time, format or search filters, which keeps the
 * controls stable while you change them. "Screenings" means visible ones:
 * not started yet, and from venues with fresh listings.
 */
export async function getListingFilterOptions(
  filters: ListingFilters,
  now: Date,
): Promise<ListingFilterOptions> {
  const window = screeningWindow({ date: filters.date, now });
  const db = getDb();

  // A visible screening of this venue on the day. In the join's ON clause
  // (not the select list), where Drizzle qualifies every column name.
  const onTheDay = window
    ? and(
        eq(screenings.venueId, venues.id),
        gte(screenings.startsAt, window.from),
        lt(screenings.startsAt, window.to),
        freshScreenings(now),
      )
    : sql`false`;

  const [venueRows, formatRows] = await Promise.all([
    // Every venue once, with its number of screenings that day (0 if none).
    db
      .select({
        slug: venues.slug,
        name: venues.name,
        area: venues.area,
        neighbourhood: venues.neighbourhood,
        screenings: count(screenings.id),
      })
      .from(venues)
      .leftJoin(screenings, onTheDay)
      .groupBy(venues.id),
    window
      ? db
          // unnest() turns each formats array into one row per format.
          .selectDistinct({
            format: sql<string>`unnest(${screenings.formats})`,
          })
          .from(screenings)
          .where(
            and(
              gte(screenings.startsAt, window.from),
              lt(screenings.startsAt, window.to),
              freshScreenings(now),
            ),
          )
      : Promise.resolve([] as { format: string }[]),
  ]);

  const allCinemas: CinemaOption[] = venueRows.map((v) => ({
    slug: v.slug,
    name: v.name,
    region: v.area && isRegionId(v.area) ? v.area : null,
    neighbourhood: v.neighbourhood,
    hasScreenings: v.screenings > 0,
  }));

  const byName = new Intl.Collator("en-GB", { sensitivity: "base" });

  const formatIds = formatRows.map((r) => r.format);
  if (filters.format && !formatIds.includes(filters.format)) {
    formatIds.push(filters.format);
  }

  return {
    // Regions in their geographic order, like the Cinemas page.
    areas: REGION_IDS.map((id) => ({
      id,
      label: regionLabel(id),
      hasScreenings: allCinemas.some((c) => c.region === id && c.hasScreenings),
    })),
    // Every cinema: the filter limits them to the selected areas with
    // `cinemaChoices` (on the server and, as areas change, in the browser).
    cinemas: allCinemas.sort((a, b) => byName.compare(a.name, b.name)),
    formats: formatIds
      .map((id) => ({ id, label: formatLabel(id) }))
      .sort((a, b) => byName.compare(a.label, b.label)),
  };
}
