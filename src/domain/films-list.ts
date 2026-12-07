/**
 * The Films page: every film with screenings in the seven-day browsing
 * window, alphabetically, 48 per page (Stage 9 of
 * docs/plans/ui-performance.md). Pure, so the order and the pages are
 * unit-tested; the query (src/queries/films.ts) supplies the rows.
 *
 * - **Order:** by title (en-GB, ignoring case, accents and a leading "The",
 *   "A" or "An", with numbers in numeric order), then the full title, then
 *   the film's id, so the order, and therefore what's on each page, never
 *   changes between requests.
 */
import type { FilmSummary } from "./listings";
import { pageCount, pageOf } from "./whats-on-page";

/** Films per page on the Films list. */
export const FILMS_LIST_PER_PAGE = 48;

export type FilmShowing = {
  film: FilmSummary;
  /** How many cinemas have upcoming screenings of it. */
  cinemaCount: number;
  /** The earliest upcoming screening. */
  next: { startsAt: Date; venueName: string };
};

/** "The Godfather" → "godfather": how film lists usually sort titles. */
export function sortableTitle(title: string): string {
  return title.replace(/^(the|a|an)\s+/i, "").toLowerCase();
}

const byTitle = new Intl.Collator("en-GB", {
  sensitivity: "base",
  numeric: true,
});

// ---------------------------------------------------------------------------
// Films list, paginated (Stage 9)
// ---------------------------------------------------------------------------

/** A film matching the Films list, before paging (from the database). */
export type FilmsListEntry = {
  filmId: number;
  film: FilmSummary;
  /** How many cinemas have screenings of it in the window. */
  cinemaCount: number;
};

/** A film's earliest screening in the window (from the database). */
export type FilmsListNext = {
  filmId: number;
  startsAt: Date;
  venueName: string;
};

/** One page of the Films list, with the total for the whole result set. */
export type FilmsListPage = {
  films: FilmShowing[];
  /** Every matching film, on any page. */
  total: number;
  page: number;
  pageCount: number;
};

/**
 * Title order ("The Abyss" under A, "Paddington 2" before "Paddington 10"),
 * then the full title, then film id: two films with the same title always
 * come in the same order.
 */
export function rankFilmsList<T extends FilmsListEntry>(
  entries: readonly T[],
): T[] {
  return [...entries].sort(
    (a, b) =>
      byTitle.compare(
        sortableTitle(a.film.title),
        sortableTitle(b.film.title),
      ) ||
      byTitle.compare(a.film.title, b.film.title) ||
      a.filmId - b.filmId,
  );
}

/** The entries on `page` (1-based) of a ranked list, and how many pages. */
export function filmsListPageOf<T>(
  ranked: readonly T[],
  page: number,
): { onPage: T[]; pageCount: number } {
  return {
    onPage: pageOf(ranked, page, FILMS_LIST_PER_PAGE),
    pageCount: pageCount(ranked.length, FILMS_LIST_PER_PAGE),
  };
}

/**
 * The page's films, in order, each with its next screening. A film without
 * one is left out (the query uses the same conditions, so it can't happen,
 * but a card without a next screening would be wrong).
 */
export function withNextScreenings(
  onPage: readonly FilmsListEntry[],
  nextScreenings: readonly FilmsListNext[],
): FilmShowing[] {
  const nextById = new Map(nextScreenings.map((n) => [n.filmId, n]));
  return onPage.flatMap(({ filmId, film, cinemaCount }) => {
    const next = nextById.get(filmId);
    return next
      ? [
          {
            film,
            cinemaCount,
            next: { startsAt: next.startsAt, venueName: next.venueName },
          },
        ]
      : [];
  });
}
