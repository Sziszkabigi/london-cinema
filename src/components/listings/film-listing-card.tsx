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
    // `.film-card` and its parts: component styles in globals.css (20 to 40
    // cards per page). On a cinema's page each card has few times, so a
    // smaller poster column (`-compact`) keeps the cards compact.
    <article
      className={`film-card ${variant === "venue" ? "film-card-compact" : "film-card-wide"}`}
    >
      {/* The poster duplicates the title link, so it's removed from the
          keyboard order (tabIndex -1) and hidden from screen readers
          (aria-hidden), so it isn't listed as an unnamed link. */}
      <Link
        href={filmHref}
        tabIndex={-1}
        aria-hidden
        className="film-card-poster"
      >
        <FilmPoster film={film} />
      </Link>

      <header className="film-card-head">
        {/* h3: film cards sit under the day's h2 heading. */}
        <h3 className="film-title sm:text-2xl">
          <Link href={filmHref}>{film.title}</Link>
        </h3>
        <FilmMeta film={film} />
      </header>

      {variant === "venue" ? (
        <div className="film-card-times">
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
        <div className="film-card-cinemas">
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
