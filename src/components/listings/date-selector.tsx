import { type DateRange, datesIn } from "@/domain/date-range";
import { dayOption } from "@/domain/display";
import { DatePill } from "./date-pill";
import { DateScroller } from "./date-scroller";

/**
 * The date selector, used on any page with dates (What's on, cinema pages):
 * every day of `range`, the seven-day browsing window (today and the next
 * six days, src/domain/date-range.ts), as plain links. `hrefForDate`
 * decides where each day links to, keeping the page's selections
 * (src/domain/listing-links.ts).
 *
 * One list of seven links at every size (Stage 10; it used to be two, one
 * hidden by CSS):
 * - Phones and tablets: a sideways-scrolling row that keeps the selected
 *   day in view (`DateScroller`).
 * - Desktop (lg and up): the same list, no longer scrolling, the seven days
 *   in one row.
 * - Without JavaScript: the same links; nothing else is needed.
 *
 * A calendar for later dates would be added here if users ask for one:
 * a wider `range`, plus a "More dates" control (see the plan, Stage 6).
 */
export function DateSelector({
  selectedDate,
  today,
  range,
  hrefForDate,
}: {
  selectedDate: string;
  today: string;
  range: DateRange;
  hrefForDate: (date: string) => string;
}) {
  return (
    <nav aria-label="Choose a date">
      <DateScroller selectedDate={selectedDate}>
        {datesIn(range).map((date) => (
          <li key={date} className="snap-start">
            <DatePill
              day={dayOption(date, today)}
              href={hrefForDate(date)}
              isSelected={date === selectedDate}
            />
          </li>
        ))}
      </DateScroller>
    </nav>
  );
}
