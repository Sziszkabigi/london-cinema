/**
 * A film's details page: the film itself, and its upcoming screenings grouped
 * by London date, then by cinema.
 */
import type { FilmSummary, Showtime, VenueSummary } from "./listings";
import { londonDateOf } from "./london-time";

export type FilmDetails = FilmSummary & {
  overview: string | null;
};

/** One cinema's showtimes within a group. */
export type VenueShowtimeGroup = {
  venue: VenueSummary;
  showtimes: Showtime[];
};

/** All of a film's screenings on one London date. */
export type ScreeningDay = {
  /** London date, "YYYY-MM-DD". */
  date: string;
  venues: VenueShowtimeGroup[];
  showtimeCount: number;
};

const byName = new Intl.Collator("en-GB", { sensitivity: "base" });

/**
 * Groups a film's screenings into London dates → cinemas → showtimes.
 *
 * Order: dates ascending; cinemas by name; showtimes by start time.
 * The date is the London calendar date, so a 23:30 BST screening counts on
 * that day, not the next (it's 22:30 UTC).
 *
 * Pure: the same rows always give the same result, whatever order they arrive in.
 */
export function groupScreeningsByDay(
  rows: { venue: VenueSummary; showtime: Showtime }[],
): ScreeningDay[] {
  const days = new Map<string, Map<string, VenueShowtimeGroup>>();

  for (const { venue, showtime } of rows) {
    const date = londonDateOf(showtime.startsAt);
    let venues = days.get(date);
    if (!venues) {
      venues = new Map();
      days.set(date, venues);
    }
    let group = venues.get(venue.slug);
    if (!group) {
      group = { venue, showtimes: [] };
      venues.set(venue.slug, group);
    }
    group.showtimes.push(showtime);
  }

  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, venues]) => {
      const venueList = [...venues.values()]
        .map(({ venue, showtimes }) => ({
          venue,
          showtimes: [...showtimes].sort(
            (a, b) =>
              a.startsAt.getTime() - b.startsAt.getTime() || a.id - b.id,
          ),
        }))
        .sort((a, b) => byName.compare(a.venue.name, b.venue.name));
      return {
        date,
        venues: venueList,
        showtimeCount: venueList.reduce((n, v) => n + v.showtimes.length, 0),
      };
    });
}
