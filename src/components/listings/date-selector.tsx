import { dayOptions } from "@/domain/display";
import {
  DATE_RANGE_DAYS,
  DATE_SELECTOR_VISIBLE_DAYS,
} from "@/domain/whats-on-filters";
import { CalendarButton } from "./calendar-button";
import { DatePill } from "./date-pill";
import { DateScroller } from "./date-scroller";

/**
 * The date selector, used on any page with a date (What's on, cinema pages).
 * `hrefForDate` decides where each day links to, e.g. keeping What's on
 * filters, or staying on a cinema's page.
 *
 * - Phones and tablets: all selectable days in a sideways-scrolling row that keeps the
 *   selected day in view.
 * - Desktop (lg and up): the next 7 days plus a "More dates" calendar button.
 *   A selected day beyond the first 7 appears as an extra pill, so the
 *   selected date is always visible.
 *
 * Both layouts are rendered, and CSS shows one. `display: none` content is
 * also hidden from screen readers, so nothing is announced twice.
 */
export function DateSelector({
  selectedDate,
  today,
  hrefForDate,
}: {
  selectedDate: string;
  today: string;
  hrefForDate: (date: string) => string;
}) {
  const days = dayOptions(today, DATE_RANGE_DAYS);
  const hrefs = Object.fromEntries(
    days.map((day) => [day.date, hrefForDate(day.date)]),
  );
  const pill = (day: (typeof days)[number]) => (
    <DatePill
      day={day}
      href={hrefs[day.date]}
      isSelected={day.date === selectedDate}
    />
  );

  const firstWeek = days.slice(0, DATE_SELECTOR_VISIBLE_DAYS);
  const selectedLater = days
    .slice(DATE_SELECTOR_VISIBLE_DAYS)
    .find((day) => day.date === selectedDate);

  return (
    <nav aria-label="Choose a date">
      {/* Mobile */}
      {/* Phones and tablets (below lg): a swipeable row. The desktop row
          (7 days + an extra selected day + "More dates") needs ~900px, so
          from md it would overflow on tablets. */}
      <div className="lg:hidden">
        <DateScroller selectedDate={selectedDate}>
          {days.map((day) => (
            <li key={day.date} className="snap-start">
              {pill(day)}
            </li>
          ))}
        </DateScroller>
      </div>

      {/* Desktop */}
      <ul className="hidden items-stretch gap-2 lg:flex">
        {firstWeek.map((day) => (
          <li key={day.date}>{pill(day)}</li>
        ))}
        {selectedLater && (
          <li className="flex items-stretch gap-2">
            <span aria-hidden className="self-center text-muted">
              …
            </span>
            {pill(selectedLater)}
          </li>
        )}
        <li className="ml-auto">
          <CalendarButton
            selectedDate={selectedDate}
            hrefs={hrefs}
            min={days[0].date}
            max={days[days.length - 1].date}
          />
        </li>
      </ul>
    </nav>
  );
}
