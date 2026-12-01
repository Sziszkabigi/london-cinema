/**
 * The shapes the website works with. Queries return these, never raw
 * database rows, so pages don't depend on table structure.
 */
import type { RegionId } from "./regions";

export type FilmSummary = {
  slug: string;
  title: string;
  releaseYear: number | null;
  runtimeMinutes: number | null;
  certificate: string | null;
  posterPath: string | null;
};

export type VenueSummary = {
  slug: string;
  name: string;
  chain: string | null;
  /** Broad region id (stored in `venues.area`), used by the "Area" filter. */
  area: RegionId | null;
  /** Local area shown with the venue, e.g. "Greenwich". */
  neighbourhood: string | null;
};

/**
 * One screening as shown to users.
 * Flags: true = reported by the source, false = not indicated (ADR 0002).
 */
export type Showtime = {
  id: number;
  startsAt: Date;
  bookingUrl: string | null;
  soldOut: boolean;
  formats: string[];
  subtitled: boolean;
  audioDescribed: boolean;
  hardOfHearing: boolean;
  relaxed: boolean;
  babyFriendly: boolean;
  notes: string | null;
};

/** A film with its showtimes, grouped by venue. Used by "What's on". */
export type FilmListing = {
  film: FilmSummary;
  venues: { venue: VenueSummary; showtimes: Showtime[] }[];
  showtimeCount: number;
};

/** One flat row per screening, as a query returns it before grouping. */
export type ShowtimeRow = {
  film: FilmSummary;
  venue: VenueSummary;
  showtime: Showtime;
};

const byName = new Intl.Collator("en-GB", { sensitivity: "base" });

/**
 * Groups flat screening rows into film → venues → showtimes.
 *
 * Order:
 * - films: most showtimes first (a simple "what's big today"), then by title;
 * - venues within a film: by name;
 * - showtimes within a venue: by start time.
 *
 * Pure: the same rows always give the same result, whatever order they arrive in.
 */
export function groupFilmListings(rows: ShowtimeRow[]): FilmListing[] {
  const films = new Map<
    string,
    {
      film: FilmSummary;
      venues: Map<string, { venue: VenueSummary; showtimes: Showtime[] }>;
    }
  >();

  for (const { film, venue, showtime } of rows) {
    let filmEntry = films.get(film.slug);
    if (!filmEntry) {
      filmEntry = { film, venues: new Map() };
      films.set(film.slug, filmEntry);
    }
    let venueEntry = filmEntry.venues.get(venue.slug);
    if (!venueEntry) {
      venueEntry = { venue, showtimes: [] };
      filmEntry.venues.set(venue.slug, venueEntry);
    }
    venueEntry.showtimes.push(showtime);
  }

  return [...films.values()]
    .map(({ film, venues }) => {
      const venueList = [...venues.values()]
        .map(({ venue, showtimes }) => ({
          venue,
          showtimes: [...showtimes].sort(
            (a, b) =>
              a.startsAt.getTime() - b.startsAt.getTime() || a.id - b.id,
          ),
        }))
        .sort((a, b) => byName.compare(a.venue.name, b.venue.name));
      const showtimeCount = venueList.reduce(
        (n, v) => n + v.showtimes.length,
        0,
      );
      return { film, venues: venueList, showtimeCount };
    })
    .sort(
      (a, b) =>
        b.showtimeCount - a.showtimeCount ||
        byName.compare(a.film.title, b.film.title),
    );
}
