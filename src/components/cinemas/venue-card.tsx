import Link from "next/link";
import { chainLabel, type VenueListItem } from "@/domain/venues";

/** A cinema on the Cinemas page: name (linked), chain, neighbourhood and address. */
export function VenueCard({ venue }: { venue: VenueListItem }) {
  return (
    <article className="h-full rounded-lg border border-line bg-surface p-5 transition-colors hover:border-foreground/20">
      <p className="text-xs font-medium tracking-wider text-gold uppercase">
        {chainLabel(venue.chain)}
      </p>
      <h3 className="mt-1 font-display text-xl leading-tight font-semibold">
        <Link
          href={`/cinemas/${venue.slug}`}
          className="transition-colors hover:text-gold"
        >
          {venue.name}
        </Link>
      </h3>
      {venue.neighbourhood && (
        <p className="mt-2 text-sm text-foreground/85">{venue.neighbourhood}</p>
      )}
      <p
        className={
          venue.neighbourhood ? "text-sm text-muted" : "mt-2 text-sm text-muted"
        }
      >
        {venue.address}
      </p>
    </article>
  );
}
