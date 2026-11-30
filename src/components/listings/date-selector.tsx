import { dayOptions } from "@/domain/display";
import {
  DATE_RANGE_DAYS,
  DATE_SELECTOR_VISIBLE_DAYS,
  whatsOnHref,
  type WhatsOnFilters,
} from "@/domain/whats-on-filters";
import { CalendarButton } from "./calendar-button";
import { DatePill } from "./date-pill";
import { DateScroller } from "./date-scroller";

/**
 * The date selector. Each day is a plain link that keeps the other filters.
 *
 * - Mobile: all selectable days in a sideways-scrolling row that keeps the
 *   selected day in view.
 * - Desktop (md and up): the next 7 days plus a "More dates" calendar button.
 *   A selected day beyond the first 7 appears as an extra pill, so the
 *   selected date is always visible.
 *
 * Both layouts are rendered, and CSS shows one. `display: none` content is
 * also hidden from screen readers, so nothing is announced twice.
 */
export function DateSelector({
  filters,
  today,
}: {
  filters: WhatsOnFilters;
  today: string;
}) {
  const days = dayOptions(today, DATE_RANGE_DAYS);
  const hrefFor = (date: string) => whatsOnHref({ ...filters, date }, today);
  const pill = (day: (typeof days)[number]) => (
    <DatePill
      day={day}
      href={hrefFor(day.date)}
      isSelected={day.date === filters.date}
    />
  );

  const firstWeek = days.slice(0, DATE_SELECTOR_VISIBLE_DAYS);
  const selectedLater = days
    .slice(DATE_SELECTOR_VISIBLE_DAYS)
    .find((day) => day.date === filters.date);

  return (
    <nav aria-label="Choose a date">
      {/* Mobile */}
      <div className="md:hidden">
        <DateScroller selectedDate={filters.date}>
          {days.map((day) => (
            <li key={day.date} className="snap-start">
              {pill(day)}
            </li>
          ))}
        </DateScroller>
      </div>

      {/* Desktop */}
      <ul className="hidden items-stretch gap-2 md:flex">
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
            filters={filters}
            today={today}
            min={days[0].date}
            max={days[days.length - 1].date}
          />
        </li>
      </ul>
    </nav>
  );
}
