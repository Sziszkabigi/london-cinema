import "server-only";

import { and, count, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { cache } from "react";
import type { FilmDetails } from "@/domain/film-screenings";
import type { ListingFilters } from "@/domain/listing-filters";
import {
  type FilmDayPage,
  filmCinemaPage,
  orderVenueShowtimes,
  rankVenues,
} from "@/domain/whats-on-page";
import { getDb } from "@/db/client";
import { films, screenings, venues } from "@/db/schema";
import {
  filmSummaryColumns,
  showtimeColumns,
  venueSummaryColumns,
} from "./columns";
import {
  dayConditions,
  selectionConditions,
  timeOfDayCondition,
} from "./conditions";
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

/**
 * A film's screenings on one date, one page of cinemas (Stage 8;
 * src/domain/whats-on-page.ts):
 *
 * - cinemas ranked by the film's matching screenings that day, then name,
 *   then id: 15 per page, or every selected cinema (no page limit);
 * - counts (cinemas, screenings) for the whole day, on any page;
 * - how many days of the seven-day window (now to `until`) have matching
 *   screenings of the film (the time of day by London hours).
 *
 * "Matching" means the date, every filter and the freshness rule (the same
 * conditions as What's on). Showtimes are loaded only for the page's
 * cinemas.
 */
export async function getFilmDay(
  filmId: number,
  filters: ListingFilters,
  now: Date,
  until: Date,
): Promise<FilmDayPage> {
  const page = filters.page ?? 1;
  // q isn't a film page filter (the title is fixed).
  const film = { ...filters, q: undefined };
  const where = dayConditions(film, now);

  const [venueRows, [days]] = await Promise.all([
    where
      ? getDb()
          .select({
            venueId: venues.id,
            slug: venues.slug,
            name: venues.name,
            screenings: count(screenings.id),
          })
          .from(screenings)
          .innerJoin(venues, eq(venues.id, screenings.venueId))
          .where(and(where, eq(screenings.filmId, filmId)))
          .groupBy(venues.id)
      : Promise.resolve([]),
    getDb()
      .select({
        count:
          sql<number>`count(distinct (${screenings.startsAt} at time zone 'Europe/London')::date)`.mapWith(
            Number,
          ),
      })
      .from(screenings)
      .innerJoin(venues, eq(venues.id, screenings.venueId))
      .where(
        and(
          eq(screenings.filmId, filmId),
          gte(screenings.startsAt, now),
          lt(screenings.startsAt, until),
          freshScreenings(now),
          ...selectionConditions(film),
          ...timeOfDayCondition(film.time),
        ),
      ),
  ]);

  const ranked = rankVenues(venueRows.map((v) => ({ ...v, filmId })));
  const { onPage, pageCount } = filmCinemaPage(
    ranked,
    page,
    filters.cinemas.length > 0,
  );
  const rows =
    where && onPage.length > 0
      ? await getDb()
          .select({ venue: venueSummaryColumns, showtime: showtimeColumns })
          .from(screenings)
          .innerJoin(venues, eq(venues.id, screenings.venueId))
          .where(
            and(
              where,
              eq(screenings.filmId, filmId),
              inArray(
                screenings.venueId,
                onPage.map((v) => v.venueId),
              ),
            ),
          )
      : [];

  return {
    venues: orderVenueShowtimes(
      onPage.map((v) => v.slug),
      rows,
    ),
    totals: {
      cinemas: ranked.length,
      showtimes: ranked.reduce((n, v) => n + v.screenings, 0),
    },
    page,
    pageCount,
    daysWithScreenings: days?.count ?? 0,
  };
}
