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
    <div className="venue-row">
      <div>
        <Link href={cinemaHref} className="venue-name">
          {venue.name}
        </Link>
        {place && <p className="venue-place">{place}</p>}
        {note && <p className="venue-note">{note}</p>}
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
