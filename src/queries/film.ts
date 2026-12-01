import "server-only";

import { and, asc, eq, gte } from "drizzle-orm";
import { cache } from "react";
import {
  type FilmDetails,
  groupScreeningsByDay,
  type ScreeningDay,
} from "@/domain/film-screenings";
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

/**
 * A film's upcoming screenings, grouped by London date, then cinema. Screenings
 * that have already started are excluded; there's no upper limit, so everything
 * the source has published is shown.
 */
export async function getUpcomingScreenings(
  filmId: number,
  now: Date,
): Promise<ScreeningDay[]> {
  const rows = await getDb()
    .select({ venue: venueSummaryColumns, showtime: showtimeColumns })
    .from(screenings)
    .innerJoin(venues, eq(venues.id, screenings.venueId))
    // Uses screenings_film_id_starts_at_idx (film_id, starts_at).
    .where(
      and(
        eq(screenings.filmId, filmId),
        gte(screenings.startsAt, now),
        freshScreenings(now),
      ),
    )
    .orderBy(asc(screenings.startsAt));

  return groupScreeningsByDay(rows);
}
