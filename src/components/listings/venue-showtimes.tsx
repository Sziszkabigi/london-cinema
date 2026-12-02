import Link from "next/link";
import { sharedNote } from "@/domain/display";
import type { Showtime, VenueSummary } from "@/domain/listings";
import { venuePlaceLabel } from "@/domain/venues";
import { ShowtimeList } from "./showtime-list";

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
  cinemaHref,
}: {
  venue: VenueSummary;
  showtimes: Showtime[];
  filmTitle: string;
  /** The cinema page link, carrying the compatible selections. */
  cinemaHref: string;
}) {
  const note = sharedNote(showtimes);
  const place = venuePlaceLabel(venue);

  return (
    <div className="grid gap-3 py-4 md:grid-cols-[13rem_1fr] md:gap-6">
      <div>
        <Link
          href={cinemaHref}
          className="font-medium transition-colors hover:text-gold"
        >
          {venue.name}
        </Link>
        {place && <p className="text-xs text-muted">{place}</p>}
        {note && <p className="mt-1 text-xs text-foreground/80">{note}</p>}
      </div>
      {/* The shared note is already shown under the cinema name. */}
      <ShowtimeList
        showtimes={showtimes}
        filmTitle={filmTitle}
        venueName={venue.name}
        showSharedNote={false}
      />
    </div>
  );
}
