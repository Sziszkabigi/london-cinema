import Link from "next/link";
import { FilmMeta } from "@/components/films/film-meta";
import { FilmPoster } from "@/components/films/film-poster";
import type { FilmListing } from "@/domain/listings";
import { MoreCinemas } from "./more-cinemas";
import { ShowtimeList } from "./showtime-list";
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
 *
 * Variants:
 * - "whats-on" (default): times grouped under each cinema's name;
 * - "venue": for a cinema's own page. The listing has a single cinema, so its
 *   name isn't repeated and the times follow the title directly.
 */
export function FilmListingCard({
  listing,
  links,
  variant = "whats-on",
  more,
}: {
  listing: FilmListing;
  /**
   * Link builders that carry the page's selections (listing-links.ts):
   * the film page, and (What's on) each cinema's page.
   */
  links: { film: (slug: string) => string; cinema?: (slug: string) => string };
  variant?: "whats-on" | "venue";
  /**
   * What's on (Stage 7): the matching cinemas not shown yet, loaded on
   * demand by "Show all cinemas (N more)". Omitted when none are hidden.
   */
  more?: Omit<
    React.ComponentProps<typeof MoreCinemas>,
    "filmHref" | "filmTitle"
  >;
}) {
  const { film, venues } = listing;
  const filmHref = links.film(film.slug);

  return (
    <article
      className={`grid grid-cols-[3.5rem_1fr] gap-x-4 rounded-lg border border-line bg-surface p-4 sm:gap-x-6 sm:p-6 ${
        // On a cinema's page each card has few times, so a smaller poster
        // keeps the cards compact.
        variant === "venue"
          ? "sm:grid-cols-[4.5rem_1fr]"
          : "sm:grid-cols-[6rem_1fr] lg:grid-cols-[7rem_1fr]"
      }`}
    >
      {/* The poster duplicates the title link, so it's removed from the
          keyboard order (tabIndex -1) and hidden from screen readers
          (aria-hidden), so it isn't listed as an unnamed link. */}
      <Link
        href={filmHref}
        tabIndex={-1}
        aria-hidden
        className="self-start sm:row-span-2"
      >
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

      {variant === "venue" ? (
        <div className="col-span-2 mt-4 min-w-0 space-y-4 sm:col-span-1 sm:col-start-2">
          {venues.map(({ venue, showtimes }) => (
            <ShowtimeList
              key={venue.slug}
              showtimes={showtimes}
              filmTitle={film.title}
              venueName={venue.name}
            />
          ))}
        </div>
      ) : (
        <div className="col-span-2 mt-2 min-w-0 divide-y divide-line sm:col-span-1 sm:col-start-2">
          {venues.map(({ venue, showtimes }) => (
            <VenueShowtimes
              key={venue.slug}
              venue={venue}
              showtimes={showtimes}
              filmTitle={film.title}
              cinemaHref={
                links.cinema?.(venue.slug) ?? `/cinemas/${venue.slug}`
              }
            />
          ))}
          {more && more.hiddenCount > 0 && (
            <MoreCinemas {...more} filmHref={filmHref} filmTitle={film.title} />
          )}
        </div>
      )}
    </article>
  );
}
