// Fails the build if this module is ever imported into a Client Component,
// so database code can never end up in the browser bundle.
import "server-only";

import {
  and,
  asc,
  count,
  eq,
  gte,
  inArray,
  lt,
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
import {
  type FilmListing,
  groupFilmListings,
  type Showtime,
  type VenueSummary,
} from "@/domain/listings";
import {
  isRegionId,
  REGION_IDS,
  type RegionId,
  regionLabel,
} from "@/domain/regions";
import { addDays, londonDateOf, londonLocalToUtc } from "@/domain/london-time";
import { screeningWindow } from "@/domain/time-of-day";
import {
  orderVenueShowtimes,
  pageCount,
  pageOf,
  rankFilms,
  rankVenues,
  shownCinemaCount,
  type VenueCount,
  type WhatsOnPage,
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
  conditions.push(...selectionConditions(filters));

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
 *
 * With `filmId` (film pages, Stage 8), only that film's screenings count:
 * the Cinema filter offers the cinemas showing it that day, and the
 * formats it's shown in.
 */
export async function getListingFilterOptions(
  filters: ListingFilters,
  now: Date,
  filmId?: number,
): Promise<ListingFilterOptions> {
  const window = screeningWindow({ date: filters.date, now });
  const db = getDb();

  // A visible screening of this venue on the day. In the join's ON clause
  // (not the select list), where Drizzle qualifies every column name.
  const ofFilm = filmId === undefined ? [] : [eq(screenings.filmId, filmId)];
  const onTheDay = window
    ? and(
        eq(screenings.venueId, venues.id),
        gte(screenings.startsAt, window.from),
        lt(screenings.startsAt, window.to),
        freshScreenings(now),
        ...ofFilm,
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
              ...ofFilm,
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

/**
 * The first London date after `date` with a visible screening matching the
 * filters (areas, cinemas, search, format, and the time of day on any day),
 * before `until` (the end of the browsing window), or null if there's
 * none: the "Next screenings" link of an empty day. One query: the first
 * matching screening in start-time order (indexed).
 */
export async function getNextScreeningDate(
  filters: ListingFilters,
  now: Date,
  until: Date,
  /** Only this film's screenings (film pages). */
  filmId?: number,
): Promise<string | null> {
  // From the start of the next London day (or now, if that's later).
  const nextDay = londonLocalToUtc(addDays(filters.date, 1), "00:00");
  const from = nextDay > now ? nextDay : now;
  const [row] = await getDb()
    .select({ startsAt: screenings.startsAt })
    .from(screenings)
    .innerJoin(films, eq(films.id, screenings.filmId))
    .innerJoin(venues, eq(venues.id, screenings.venueId))
    .where(
      and(
        gte(screenings.startsAt, from),
        lt(screenings.startsAt, until),
        freshScreenings(now),
        ...(filmId === undefined ? [] : [eq(screenings.filmId, filmId)]),
        ...selectionConditions(filters),
        ...timeOfDayCondition(filters.time),
      ),
    )
    .orderBy(asc(screenings.startsAt))
    .limit(1);
  return row ? londonDateOf(row.startsAt) : null;
}

// ---------------------------------------------------------------------------
// What's on, paginated (Stage 7)
// ---------------------------------------------------------------------------

/** Matching screenings per cinema, for the given films (one GROUP BY). */
async function venueCounts(
  where: SQL,
  filmIds: number[],
): Promise<(VenueCount & { slug: string })[]> {
  if (filmIds.length === 0) return [];
  return getDb()
    .select({
      filmId: screenings.filmId,
      venueId: venues.id,
      slug: venues.slug,
      name: venues.name,
      screenings: count(screenings.id),
    })
    .from(screenings)
    .innerJoin(films, eq(films.id, screenings.filmId))
    .innerJoin(venues, eq(venues.id, screenings.venueId))
    .where(and(where, inArray(screenings.filmId, filmIds)))
    .groupBy(screenings.filmId, venues.id);
}

/** The showtimes of the given (film, cinema) pairs, with their ids. */
async function pairRows(where: SQL, pairs: [number, number][]) {
  if (pairs.length === 0) return [];
  const pairList = sql.join(
    pairs.map(([filmId, venueId]) => sql`(${filmId}, ${venueId})`),
    sql`, `,
  );
  return getDb()
    .select({
      filmId: films.id,
      film: filmSummaryColumns,
      venue: venueSummaryColumns,
      showtime: showtimeColumns,
    })
    .from(screenings)
    .innerJoin(films, eq(films.id, screenings.filmId))
    .innerJoin(venues, eq(venues.id, screenings.venueId))
    .where(
      and(
        where,
        sql`(${screenings.filmId}, ${screenings.venueId}) in (${pairList})`,
      ),
    );
}

/**
 * One page of What's on (src/domain/whats-on-page.ts): the films on
 * `filters.page`, each with the cinemas its card shows (at most 6, or every
 * selected cinema), plus counts for the whole result set.
 *
 * Three small queries, all with the same conditions as the listings:
 * 1. matching screenings per film (one row per film: totals and order);
 * 2. matching screenings per cinema, for the page's films only;
 * 3. the showtimes of the cinemas shown, and nothing else.
 *
 * Ranking happens in TypeScript on the per-film counts, with the app's
 * en-GB collator (PostgreSQL can't ignore accents without the `unaccent`
 * extension, which would be a schema change). A page past the last one
 * returns no films; the page redirects to the canonical URL.
 */
export async function getWhatsOnPage(
  filters: ListingFilters,
  now: Date,
): Promise<WhatsOnPage> {
  const page = filters.page ?? 1;
  const where = dayConditions(filters, now);
  if (!where) {
    return {
      films: [],
      totals: { films: 0, showtimes: 0 },
      page,
      pageCount: 1,
    };
  }

  const filmCounts = await getDb()
    .select({
      filmId: films.id,
      title: films.title,
      screenings: count(screenings.id),
    })
    .from(screenings)
    .innerJoin(films, eq(films.id, screenings.filmId))
    .innerJoin(venues, eq(venues.id, screenings.venueId))
    .where(where)
    .groupBy(films.id);
  const ranked = rankFilms(filmCounts);
  const totals = {
    films: ranked.length,
    showtimes: ranked.reduce((n, f) => n + f.screenings, 0),
  };
  const onPage = pageOf(ranked, page);

  const venuesByFilm = Map.groupBy(
    await venueCounts(
      where,
      onPage.map((f) => f.filmId),
    ),
    (v) => v.filmId,
  );
  const selection = filters.cinemas.length > 0;
  const shown = new Map(
    onPage.map((f) => {
      const ranking = rankVenues(venuesByFilm.get(f.filmId) ?? []);
      return [
        f.filmId,
        ranking.slice(0, shownCinemaCount(ranking.length, selection)),
      ];
    }),
  );
  const rows = Map.groupBy(
    await pairRows(
      where,
      [...shown].flatMap(([filmId, vs]) =>
        vs.map((v) => [filmId, v.venueId] as [number, number]),
      ),
    ),
    (r) => r.filmId,
  );

  return {
    films: onPage.flatMap((f) => {
      const filmRows = rows.get(f.filmId) ?? [];
      if (filmRows.length === 0) return [];
      const matchingCinemas = venuesByFilm.get(f.filmId)?.length ?? 0;
      const shownVenues = shown.get(f.filmId) ?? [];
      return [
        {
          film: filmRows[0].film,
          venues: orderVenueShowtimes(
            shownVenues.map((v) => v.slug),
            filmRows,
          ),
          showtimeCount: f.screenings,
          hiddenCinemas: matchingCinemas - shownVenues.length,
        },
      ];
    }),
    totals,
    page,
    pageCount: pageCount(totals.films),
  };
}

/**
 * The cinemas a What's on card doesn't show at first ("Show all cinemas"):
 * every matching cinema after the first 6, in the same order, for the same
 * date and filters. None when cinemas are selected (they're all shown).
 */
export async function getHiddenCinemas(
  filters: ListingFilters,
  filmSlug: string,
  now: Date,
): Promise<{ venue: VenueSummary; showtimes: Showtime[] }[]> {
  if (filters.cinemas.length > 0) return [];
  const where = dayConditions(filters, now);
  if (!where) return [];
  const [film] = await getDb()
    .select({ id: films.id })
    .from(films)
    .where(eq(films.slug, filmSlug))
    .limit(1);
  if (!film) return [];
  const ranking = rankVenues(await venueCounts(where, [film.id]));
  const hidden = ranking.slice(shownCinemaCount(ranking.length, false));
  const rows = await pairRows(
    where,
    hidden.map((v) => [film.id, v.venueId] as [number, number]),
  );
  return orderVenueShowtimes(
    hidden.map((v) => v.slug),
    rows,
  );
}
