import "server-only";

import {
  and,
  asc,
  countDistinct,
  eq,
  gte,
  ilike,
  inArray,
  lt,
  type SQL,
} from "drizzle-orm";
import {
  type FilmsListPage,
  filmsListPageOf,
  rankFilmsList,
  withNextScreenings,
} from "@/domain/films-list";
import { getDb } from "@/db/client";
import { films, screenings, venues } from "@/db/schema";
import { filmSummaryColumns } from "./columns";
import { escapeLikePattern } from "./escape-like";
import { freshScreenings } from "./freshness";

/**
 * One page of the Films list (Stage 9; src/domain/films-list.ts): 48 films
 * with screenings from `now` (so today's started screenings don't count)
 * until `until`, the end of the seven-day window (midnight, London, after
 * its last day), optionally matching a title search. Venues with stale
 * listings are hidden (the freshness rule). Two small queries:
 *
 * 1. one row per matching film: its summary and how many cinemas show it
 *    in the window (gives the total and the order);
 * 2. the earliest screening of each of the page's films only.
 *
 * Ranking happens in TypeScript with the app's en-GB collator, like What's
 * on: PostgreSQL can't ignore accents (without the `unaccent` extension, a
 * schema change) or a leading "The". The search is title-only and, for the
 * same reason, not accent-insensitive. A page past the last one returns no
 * films; the page redirects.
 */
export async function getFilmsListPage(
  { q, page = 1 }: { q?: string; page?: number },
  now: Date,
  until: Date,
): Promise<FilmsListPage> {
  const conditions: SQL[] = [
    gte(screenings.startsAt, now),
    lt(screenings.startsAt, until),
    freshScreenings(now),
  ];
  if (q) conditions.push(ilike(films.title, `%${escapeLikePattern(q)}%`));
  const where = and(...conditions);
  const db = getDb();

  const entries = await db
    .select({
      filmId: films.id,
      film: filmSummaryColumns,
      cinemaCount: countDistinct(screenings.venueId),
    })
    .from(screenings)
    .innerJoin(films, eq(films.id, screenings.filmId))
    .where(where)
    .groupBy(films.id);
  const ranked = rankFilmsList(entries);
  const { onPage, pageCount } = filmsListPageOf(ranked, page);
  if (onPage.length === 0) {
    return { films: [], total: ranked.length, page, pageCount };
  }

  // DISTINCT ON keeps the first row of each film_id group in the ORDER BY
  // order: the earliest screening; at the same time, the first one stored.
  const nextScreenings = await db
    .selectDistinctOn([screenings.filmId], {
      filmId: screenings.filmId,
      startsAt: screenings.startsAt,
      venueName: venues.name,
    })
    .from(screenings)
    .innerJoin(films, eq(films.id, screenings.filmId))
    .innerJoin(venues, eq(venues.id, screenings.venueId))
    .where(
      and(
        where,
        inArray(
          screenings.filmId,
          onPage.map((e) => e.filmId),
        ),
      ),
    )
    .orderBy(screenings.filmId, asc(screenings.startsAt), asc(screenings.id));

  return {
    films: withNextScreenings(onPage, nextScreenings),
    total: ranked.length,
    page,
    pageCount,
  };
}
