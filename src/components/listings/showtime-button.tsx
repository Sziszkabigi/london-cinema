import { Fragment } from "react";
import { Badge } from "@/components/ui/badge";
import { formatLondonTime, showtimeBadges } from "@/domain/display";
import type { Showtime } from "@/domain/listings";

/**
 * One screening time.
 *
 * Every button has the same fixed height and structure: the time, then one
 * reserved line for badges (or "Sold out"), possibly empty. Badges never wrap,
 * so extra badges make a button wider, never taller. A note that isn't shared
 * by the whole group sits as a small caption below the button.
 *
 * Bookable screenings link to the cinema's booking page in a new tab. The
 * link's accessible name is built from its content, starting with exactly
 * what's visible (WCAG 2.5.3 Label in Name), then visually hidden context:
 * "13:00 IMAX, book Dune: Part Two at Vue Islington (opens in a new tab)".
 *
 * Sold-out screenings aren't links (there's nothing to book), and say
 * "Sold out" in words, not only with strikethrough.
 */
export function ShowtimeButton({
  showtime,
  filmTitle,
  venueName,
  showNotes = true,
}: {
  showtime: Showtime;
  filmTitle: string;
  venueName: string;
  /** Hide the visible note, e.g. when the group already shows it once.
   *  Screen readers still hear it in the label. */
  showNotes?: boolean;
}) {
  const time = formatLondonTime(showtime.startsAt);
  const badges = showtimeBadges(showtime);
  const details = [...badges.map((b) => b.label), showtime.notes].filter(
    Boolean,
  );
  const context = `${time}, ${filmTitle} at ${venueName}${details.length ? `, ${details.join(", ")}` : ""}`;
  const isBookable = !showtime.soldOut && Boolean(showtime.bookingUrl);

  // The reserved second line: badges, or the reason it can't be booked.
  // A bookable time without badges gets an empty line from CSS instead
  // (`.showtime-bookable::after` in globals.css): one element fewer.
  const badgeLine = isBookable ? (
    badges.length > 0 && (
      <span className="showtime-badges">
        {badges.map((badge, i) => (
          <Fragment key={badge.key}>
            {i > 0 && " "}
            <Badge badge={badge} />
          </Fragment>
        ))}
      </span>
    )
  ) : (
    <span className="showtime-badges">
      <span className="text-[10px] font-medium tracking-wider uppercase">
        {showtime.soldOut ? "Sold out" : "No booking link"}
      </span>
    </span>
  );

  const button = isBookable ? (
    // The time is the link's own text (styled by `.showtime`). Spaces
    // between the parts keep the accessible name readable ("13:00 IMAX
    // 3D"); in this flex layout they don't render.
    <a
      href={showtime.bookingUrl ?? undefined}
      target="_blank"
      rel="noopener noreferrer"
      className="showtime showtime-bookable"
    >
      {time} {badgeLine}
      <span className="sr-only">
        {`, book ${filmTitle} at ${venueName}${showtime.notes ? `, ${showtime.notes}` : ""} (opens in a new tab)`}
      </span>
    </a>
  ) : (
    // Not a link, so the description is real (visually hidden) text rather
    // than aria-label: screen readers ignore aria-label on plain elements.
    <span className="showtime showtime-unavailable">
      <span aria-hidden className="contents">
        <span className="line-through decoration-muted/70">{time}</span>{" "}
        {badgeLine}
      </span>
      <span className="sr-only">
        {`${context}, ${showtime.soldOut ? "sold out" : "booking not available"}`}
      </span>
    </span>
  );

  // The list item (`.showtime-item`, in ShowtimeList) stacks the button and
  // its note; no wrapper element of its own.
  return (
    <>
      {button}
      {showNotes && showtime.notes && (
        // Already included in the button's label, so hidden from screen readers.
        <span aria-hidden className="showtime-note">
          {showtime.notes}
        </span>
      )}
    </>
  );
}
