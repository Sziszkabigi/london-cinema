import Link from "next/link";
import { areaLabel } from "@/domain/areas";
import { sharedNote } from "@/domain/display";
import type { Showtime, VenueSummary } from "@/domain/listings";
import { ShowtimeButton } from "./showtime-button";

/**
 * One cinema's showtimes for a film. On small screens the cinema name sits
 * above its times. From the md breakpoint they sit side by side, so times
 * line up in a column down the card.
 *
 * A note shared by all the times (e.g. "Korean with English subtitles") is
 * shown once under the cinema name instead of on every time.
 */
export function VenueShowtimes({
  venue,
  showtimes,
  filmTitle,
}: {
  venue: VenueSummary;
  showtimes: Showtime[];
  filmTitle: string;
}) {
  const note = sharedNote(showtimes);

  return (
    <div className="grid gap-3 py-4 md:grid-cols-[13rem_1fr] md:gap-6">
      <div>
        <Link
          href={`/cinemas/${venue.slug}`}
          className="font-medium transition-colors hover:text-gold"
        >
          {venue.name}
        </Link>
        {venue.area && (
          <p className="text-xs text-muted">{areaLabel(venue.area)}</p>
        )}
        {note && <p className="mt-1 text-xs text-foreground/80">{note}</p>}
      </div>
      <ul
        className="flex flex-wrap items-start gap-2"
        aria-label={`Showtimes at ${venue.name}`}
      >
        {showtimes.map((showtime) => (
          <li key={showtime.id}>
            <ShowtimeButton
              showtime={showtime}
              filmTitle={filmTitle}
              venueName={venue.name}
              showNotes={note === null}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
