/**
 * The Films page: every film with upcoming screenings, alphabetically.
 */
import type { FilmSummary } from "./listings";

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

/**
 * Merges per-film counts with each film's next screening, sorted by title
 * (ignoring a leading "The", "A" or "An"). Films without a next screening are
 * left out (they have nothing upcoming).
 */
export function mergeFilmShowings(
  counts: { film: FilmSummary; cinemaCount: number }[],
  nextScreenings: { filmSlug: string; startsAt: Date; venueName: string }[],
): FilmShowing[] {
  const nextBySlug = new Map(nextScreenings.map((n) => [n.filmSlug, n]));
  return counts
    .flatMap(({ film, cinemaCount }) => {
      const next = nextBySlug.get(film.slug);
      return next
        ? [
            {
              film,
              cinemaCount,
              next: { startsAt: next.startsAt, venueName: next.venueName },
            },
          ]
        : [];
    })
    .sort((a, b) =>
      byTitle.compare(sortableTitle(a.film.title), sortableTitle(b.film.title)),
    );
}
