import { sharedNote } from "@/domain/display";
import type { Showtime } from "@/domain/listings";
import { ShowtimeButton } from "./showtime-button";

/**
 * A row of showtime buttons for one film at one cinema.
 *
 * A note shared by every time (e.g. "Korean with English subtitles") is shown
 * once above the times instead of on each button (`showSharedNote`). Callers
 * that already display it elsewhere can turn that off.
 */
export function ShowtimeList({
  showtimes,
  filmTitle,
  venueName,
  showSharedNote = true,
}: {
  showtimes: Showtime[];
  filmTitle: string;
  venueName: string;
  showSharedNote?: boolean;
}) {
  const note = sharedNote(showtimes);

  return (
    <div className="space-y-2">
      {showSharedNote && note && (
        <p className="text-xs text-foreground/80">{note}</p>
      )}
      <ul
        className="flex flex-wrap items-start gap-2"
        aria-label={`Showtimes for ${filmTitle} at ${venueName}`}
      >
        {showtimes.map((showtime) => (
          <li key={showtime.id}>
            <ShowtimeButton
              showtime={showtime}
              filmTitle={filmTitle}
              venueName={venueName}
              showNotes={note === null}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
