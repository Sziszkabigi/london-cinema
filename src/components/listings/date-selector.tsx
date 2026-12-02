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
 * - Phones and tablets: a sideways-scrolling row that keeps the selected
 *   day in view.
 * - Desktop (lg and up): the seven days in one row.
 * - Without JavaScript: the same links; nothing else is needed.
 *
 * Both layouts are rendered, and CSS shows one. `display: none` content is
 * also hidden from screen readers, so nothing is announced twice.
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
  const pills = datesIn(range).map((date) => ({
    date,
    pill: (
      <DatePill
        day={dayOption(date, today)}
        href={hrefForDate(date)}
        isSelected={date === selectedDate}
      />
    ),
  }));

  return (
    <nav aria-label="Choose a date">
      {/* Phones and tablets (below lg): a swipeable row. */}
      <div className="lg:hidden">
        <DateScroller selectedDate={selectedDate}>
          {pills.map(({ date, pill }) => (
            <li key={date} className="snap-start">
              {pill}
            </li>
          ))}
        </DateScroller>
      </div>

      {/* Desktop */}
      <ul className="hidden items-stretch gap-2 lg:flex">
        {pills.map(({ date, pill }) => (
          <li key={date}>{pill}</li>
        ))}
      </ul>
    </nav>
  );
}
