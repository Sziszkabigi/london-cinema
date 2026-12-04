/**
 * What's on, paginated (Stage 7 of docs/plans/ui-performance.md, refined
 * 2026-12-02): which films are on which page, which cinemas each film card
 * shows, and the counts. Pure, so the rules are unit-tested; the queries
 * (src/queries/whats-on.ts) supply the counts.
 *
 * - **Films:** 20 per page, by matching screenings (descending), then title
 *   (en-GB, ignoring case and accents), then film id, so the order (and
 *   what's on each page) never changes between requests.
 * - **Cinemas in a card:** by the film's matching screenings there
 *   (descending), then cinema name, then venue id. At most 6 are shown,
 *   unless cinemas are explicitly selected: then all of them are.
 * - **Counts** always cover everything that matches, shown or not.
 */
import type { FilmListing, Showtime, VenueSummary } from "./listings";

export const FILMS_PER_PAGE = 20;

/** Cinemas a film card shows at first, when no cinema is selected. */
export const CINEMAS_PER_FILM = 6;

/** Cinemas per page on a film's page (Stage 8), when none is selected. */
export const FILM_CINEMAS_PER_PAGE = 15;

const collator = new Intl.Collator("en-GB", { sensitivity: "base" });

/** A film's matching screenings on the day (from the database). */
export type FilmCount = { filmId: number; title: string; screenings: number };

/** A film's matching screenings at one cinema (from the database). */
export type VenueCount = {
  filmId: number;
  venueId: number;
  name: string;
  screenings: number;
};

/** Most screenings first, then title (en-GB), then film id. */
export function rankFilms<T extends FilmCount>(films: readonly T[]): T[] {
  return [...films].sort(
    (a, b) =>
      b.screenings - a.screenings ||
      collator.compare(a.title, b.title) ||
      a.filmId - b.filmId,
  );
}

/** Most screenings first, then cinema name (en-GB), then venue id. */
export function rankVenues<T extends VenueCount>(venues: readonly T[]): T[] {
  return [...venues].sort(
    (a, b) =>
      b.screenings - a.screenings ||
      collator.compare(a.name, b.name) ||
      a.venueId - b.venueId,
  );
}

/** How many pages `total` films need (at least 1, so page 1 always exists). */
export function pageCount(total: number, perPage = FILMS_PER_PAGE): number {
  return Math.max(1, Math.ceil(total / perPage));
}

/** The items on `page` (1-based) of a ranked list. */
export function pageOf<T>(
  ranked: readonly T[],
  page: number,
  perPage = FILMS_PER_PAGE,
): T[] {
  return ranked.slice((page - 1) * perPage, page * perPage);
}

/** "Showing 21–40 of 71 films": the first and last position on `page`. */
export function pagePosition(
  page: number,
  total: number,
  perPage = FILMS_PER_PAGE,
): { first: number; last: number } {
  if (total === 0) return { first: 0, last: 0 };
  const first = (page - 1) * perPage + 1;
  return { first, last: Math.min(total, page * perPage) };
}

/**
 * The page numbers to link to: all of them up to 7 pages; otherwise the
 * first, the last, and the current one with its neighbours, with gaps
 * ("…") between. E.g. page 5 of 12 → 1 … 4 5 6 … 12.
 */
export function pageNumbers(page: number, count: number): (number | "gap")[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const wanted = new Set([1, count, page - 1, page, page + 1]);
  const numbers = [...wanted]
    .filter((n) => n >= 1 && n <= count)
    .sort((a, b) => a - b);
  const result: (number | "gap")[] = [];
  for (const [i, n] of numbers.entries()) {
    if (i > 0 && n - numbers[i - 1] > 1) result.push("gap");
    result.push(n);
  }
  return result;
}

/**
 * How many of a film's matching cinemas its card shows at first: all of
 * them when cinemas are explicitly selected (the filter already limits them
 * to the selection), otherwise at most 6.
 */
export function shownCinemaCount(
  matching: number,
  hasCinemaSelection: boolean,
): number {
  return hasCinemaSelection ? matching : Math.min(matching, CINEMAS_PER_FILM);
}

/** A film card on What's on. */
export type WhatsOnFilm = FilmListing & {
  /** Matching cinemas not shown yet ("Show all cinemas (N more)"). */
  hiddenCinemas: number;
};

/** One page of What's on, with counts for the whole result set. */
export type WhatsOnPage = {
  films: WhatsOnFilm[];
  /** Every matching film and screening on the day, on any page. */
  totals: { films: number; showtimes: number };
  page: number;
  pageCount: number;
};

/** The venues and showtimes of the shown cinemas, in ranking order. */
export function orderVenueShowtimes(
  rankedVenueSlugs: readonly string[],
  rows: readonly { venue: VenueSummary; showtime: Showtime }[],
): { venue: VenueSummary; showtimes: Showtime[] }[] {
  const byVenue = new Map<
    string,
    { venue: VenueSummary; showtimes: Showtime[] }
  >();
  for (const { venue, showtime } of rows) {
    let entry = byVenue.get(venue.slug);
    if (!entry) {
      entry = { venue, showtimes: [] };
      byVenue.set(venue.slug, entry);
    }
    entry.showtimes.push(showtime);
  }
  return rankedVenueSlugs.flatMap((slug) => {
    const entry = byVenue.get(slug);
    if (!entry) return [];
    entry.showtimes.sort(
      (a, b) => a.startsAt.getTime() - b.startsAt.getTime() || a.id - b.id,
    );
    return [entry];
  });
}

// ---------------------------------------------------------------------------
// A film's page for one date (Stage 8)
// ---------------------------------------------------------------------------

/**
 * The cinemas on one page of a film's day, from the ranked list (most
 * screenings, then name, then id): 15 per page, or every one of them when
 * cinemas are explicitly selected (the filter already limits them to the
 * selection; no page limit then).
 */
export function filmCinemaPage<T>(
  ranked: readonly T[],
  page: number,
  hasCinemaSelection: boolean,
): { onPage: T[]; pageCount: number } {
  if (hasCinemaSelection) {
    return { onPage: page === 1 ? [...ranked] : [], pageCount: 1 };
  }
  return {
    onPage: pageOf(ranked, page, FILM_CINEMAS_PER_PAGE),
    pageCount: pageCount(ranked.length, FILM_CINEMAS_PER_PAGE),
  };
}

/** A film's screenings on one date: one page of cinemas, plus counts. */
export type FilmDayPage = {
  venues: { venue: VenueSummary; showtimes: Showtime[] }[];
  /** Every matching cinema and screening on the date, on any page. */
  totals: { cinemas: number; showtimes: number };
  page: number;
  pageCount: number;
  /** Dates in the seven-day window with matching screenings of the film. */
  daysWithScreenings: number;
};
