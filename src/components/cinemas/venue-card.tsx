import Link from "next/link";
import { chainLabel, type VenueListItem } from "@/domain/venues";

/**
 * A cinema on the Cinemas page: name (linked), chain, neighbourhood and
 * address. `.venue-card` and its parts: component styles in globals.css
 * (every cinema, on one page).
 */
export function VenueCard({ venue }: { venue: VenueListItem }) {
  return (
    <article className="venue-card">
      <p className="venue-card-chain">{chainLabel(venue.chain)}</p>
      <h3 className="venue-card-name">
        <Link href={`/cinemas/${venue.slug}`}>{venue.name}</Link>
      </h3>
      {venue.neighbourhood && (
        <p className="venue-card-area">{venue.neighbourhood}</p>
      )}
      <p
        className={
          venue.neighbourhood ? "venue-card-address" : "venue-card-address mt-2"
        }
      >
        {venue.address}
      </p>
    </article>
  );
}
