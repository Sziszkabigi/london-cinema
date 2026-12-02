import "server-only";

import {
  and,
  asc,
  countDistinct,
  eq,
  gte,
  ilike,
  lt,
  type SQL,
} from "drizzle-orm";
import { type FilmShowing, mergeFilmShowings } from "@/domain/films-list";
import { getDb } from "@/db/client";
import { films, screenings, venues } from "@/db/schema";
import { filmSummaryColumns } from "./columns";
import { escapeLikePattern } from "./escape-like";
import { freshScreenings } from "./freshness";

/**
 * Every film with upcoming screenings before `until` (the end of the
 * browsing window; no limit when omitted), optionally matching a title
 * search, with how many cinemas show it and its next screening. Sorted by
 * title.
 */
export async function listFilmsShowing(
  { q }: { q?: string },
  now: Date,
  until?: Date,
): Promise<FilmShowing[]> {
  const conditions: SQL[] = [
    gte(screenings.startsAt, now),
    freshScreenings(now),
  ];
  if (until) conditions.push(lt(screenings.startsAt, until));
  if (q) conditions.push(ilike(films.title, `%${escapeLikePattern(q)}%`));
  const where = and(...conditions);
  const db = getDb();

  const [counts, nextScreenings] = await Promise.all([
    // One row per film: how many different cinemas show it.
    db
      .select({
        film: filmSummaryColumns,
        cinemaCount: countDistinct(screenings.venueId),
      })
      .from(screenings)
      .innerJoin(films, eq(films.id, screenings.filmId))
      .where(where)
      .groupBy(films.id),
    // One row per film: its earliest upcoming screening. DISTINCT ON keeps
    // the first row of each film_id group in the ORDER BY order.
    db
      .selectDistinctOn([screenings.filmId], {
        filmSlug: films.slug,
        startsAt: screenings.startsAt,
        venueName: venues.name,
      })
      .from(screenings)
      .innerJoin(films, eq(films.id, screenings.filmId))
      .innerJoin(venues, eq(venues.id, screenings.venueId))
      .where(where)
      .orderBy(screenings.filmId, asc(screenings.startsAt)),
  ]);

  return mergeFilmShowings(counts, nextScreenings);
}
