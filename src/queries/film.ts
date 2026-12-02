import "server-only";

import {
  and,
  arrayContains,
  asc,
  eq,
  gte,
  inArray,
  type SQL,
  sql,
} from "drizzle-orm";
import { cache } from "react";
import {
  type FilmDetails,
  groupScreeningsByDay,
  type ScreeningDay,
} from "@/domain/film-screenings";
import type { ListingFilters } from "@/domain/listing-filters";
import { timeOfDayHours } from "@/domain/time-of-day";
import { getDb } from "@/db/client";
import { films, screenings, venues } from "@/db/schema";
import {
  filmSummaryColumns,
  showtimeColumns,
  venueSummaryColumns,
} from "./columns";
import { freshScreenings } from "./freshness";

/**
 * A film by its URL slug, or null if there's no such film.
 *
 * Wrapped in React's `cache()`: the film page and its generateMetadata both
 * ask for the film, and within one request the database is queried once.
 */
export const getFilmBySlug = cache(
  async (slug: string): Promise<(FilmDetails & { id: number }) | null> => {
    const [film] = await getDb()
      .select({
        id: films.id,
        ...filmSummaryColumns,
        overview: films.overview,
      })
      .from(films)
      .where(eq(films.slug, slug))
      .limit(1);
    return film ?? null;
  },
);

/** The selections a film page applies (see `filmPageFilters`). */
export type FilmScreeningFilters = Pick<
  ListingFilters,
  "areas" | "cinemas" | "time" | "format"
>;

/**
 * A film's upcoming screenings, grouped by London date, then cinema. Screenings
 * that have already started are excluded; there's no upper limit, so everything
 * the source has published is shown.
 *
 * Optional filters, with What's on's logic (OR within a filter, AND between
 * filters): any selected area, any selected cinema, the time of day (by
 * London start time, on every day) and the format.
 */
export async function getUpcomingScreenings(
  filmId: number,
  now: Date,
  filters: FilmScreeningFilters = { areas: [], cinemas: [] },
): Promise<ScreeningDay[]> {
  const conditions: SQL[] = [
    eq(screenings.filmId, filmId),
    gte(screenings.startsAt, now),
    freshScreenings(now),
  ];
  if (filters.areas.length > 0) {
    conditions.push(inArray(venues.area, filters.areas));
  }
  if (filters.cinemas.length > 0) {
    conditions.push(inArray(venues.slug, filters.cinemas));
  }
  if (filters.time) {
    // The London hour of the start time, so BST and GMT are both right.
    const { from, to } = timeOfDayHours(filters.time);
    const hour = sql`extract(hour from ${screenings.startsAt} at time zone 'Europe/London')`;
    conditions.push(sql`${hour} >= ${from}`);
    if (to !== null) conditions.push(sql`${hour} < ${to}`);
  }
  if (filters.format) {
    conditions.push(arrayContains(screenings.formats, [filters.format]));
  }

  const rows = await getDb()
    .select({ venue: venueSummaryColumns, showtime: showtimeColumns })
    .from(screenings)
    .innerJoin(venues, eq(venues.id, screenings.venueId))
    // Uses screenings_film_id_starts_at_idx (film_id, starts_at).
    .where(and(...conditions))
    .orderBy(asc(screenings.startsAt));

  return groupScreeningsByDay(rows);
}
