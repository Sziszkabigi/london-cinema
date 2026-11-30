import Link from "next/link";
import { FilmMeta } from "@/components/films/film-meta";
import { FilmPoster } from "@/components/films/film-poster";
import type { FilmListing } from "@/domain/listings";
import { VenueShowtimes } from "./venue-showtimes";

/**
 * A film with its showtimes grouped by cinema. Showtimes-focused rather than a
 * large poster grid.
 *
 * Layout (CSS grid, the same markup at every size):
 * - mobile: poster and title side by side, cinemas and times below at full
 *   card width, so times get as much room as possible;
 * - sm and up: poster in a left column spanning the card, title and times to
 *   its right.
 */
export function FilmListingCard({ listing }: { listing: FilmListing }) {
  const { film, venues } = listing;
  const filmHref = `/films/${film.slug}`;

  return (
    <article className="grid grid-cols-[3.5rem_1fr] gap-x-4 rounded-lg border border-line bg-surface p-4 sm:grid-cols-[6rem_1fr] sm:gap-x-6 sm:p-6 lg:grid-cols-[7rem_1fr]">
      {/* The poster duplicates the title link, so it's removed from the
          keyboard order (tabIndex -1); screen readers skip it (aria-hidden). */}
      <Link href={filmHref} tabIndex={-1} className="self-start sm:row-span-2">
        <FilmPoster film={film} />
      </Link>

      <header className="min-w-0 space-y-1 self-center sm:self-start">
        {/* h3: film cards sit under the day's h2 heading. */}
        <h3 className="font-display text-xl leading-tight font-semibold sm:text-2xl">
          <Link href={filmHref} className="transition-colors hover:text-gold">
            {film.title}
          </Link>
        </h3>
        <FilmMeta film={film} />
      </header>

      <div className="col-span-2 mt-2 min-w-0 divide-y divide-line sm:col-span-1 sm:col-start-2">
        {venues.map(({ venue, showtimes }) => (
          <VenueShowtimes
            key={venue.slug}
            venue={venue}
            showtimes={showtimes}
            filmTitle={film.title}
          />
        ))}
      </div>
    </article>
  );
}
