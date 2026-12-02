import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { describeDay } from "@/domain/display";
import {
  hasActiveListingFilters,
  type ListingFilters,
} from "@/domain/listing-filters";
import {
  dateHref,
  type EmptyStateAction,
  emptyStateActions,
} from "@/domain/listing-links";
import { addDays } from "@/domain/london-time";

/**
 * Explains why nothing is showing, with the most useful next steps.
 *
 * With filters, every way out keeps the other selections: the next day with
 * the same filters, or the same day without the time, format or search,
 * and finally "Clear filters" (which keeps only the date). Selected
 * cinemas stay selected; if none of them has screenings that day, it says
 * so by name.
 */
export function WhatsOnEmptyState({
  filters,
  today,
  lastDate,
  idleCinemas,
}: {
  filters: ListingFilters;
  today: string;
  /** The last selectable date. */
  lastDate: string;
  /** Names of selected cinemas with no screenings that day (any time). */
  idleCinemas: string[];
}) {
  const day = describeDay(filters.date, today);

  if (hasActiveListingFilters(filters)) {
    const actions = emptyStateActions(
      filters,
      { today, lastDate },
      addDays(filters.date, 1),
    );
    const clear = actions.find((a) => a.kind === "clear");
    const others = actions.filter((a) => a.kind !== "clear");
    const allIdle =
      filters.cinemas.length > 0 &&
      idleCinemas.length === filters.cinemas.length;
    return (
      <EmptyState title="No screenings match your filters">
        <p>
          {allIdle
            ? `${listOf(idleCinemas)} ${idleCinemas.length === 1 ? "has" : "have"} no screenings on ${day.fullLabel}.`
            : "Try a different day, or remove some filters."}
        </p>
        {others.length > 0 && (
          <ul className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2">
            {others.map((action) => (
              <li key={action.kind}>
                <Link
                  href={action.href}
                  scroll={false}
                  className="text-foreground underline decoration-line underline-offset-4 transition-colors hover:text-gold"
                >
                  {actionLabel(action, filters.date, today)}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {clear && (
          <EmptyStateLink href={clear.href}>Clear filters</EmptyStateLink>
        )}
      </EmptyState>
    );
  }

  if (filters.date === today) {
    return (
      <EmptyState title="That's all for today">
        <p>Today&apos;s remaining screenings have started.</p>
        <EmptyStateLink href={dateHref(filters, addDays(today, 1), today)}>
          See tomorrow&apos;s listings
        </EmptyStateLink>
      </EmptyState>
    );
  }

  return (
    <EmptyState title="Nothing listed for this day yet">
      <p>Cinemas usually publish their listings a week or two ahead.</p>
      <EmptyStateLink href="/">See what&apos;s on today</EmptyStateLink>
    </EmptyState>
  );
}

function actionLabel(
  action: EmptyStateAction,
  date: string,
  today: string,
): string {
  switch (action.kind) {
    case "next-day":
      return `Try ${describeDay(addDays(date, 1), today).label}`;
    case "any-time":
      return "Any time of day";
    case "all-formats":
      return "All formats";
    case "clear-search":
      return "Clear search";
    case "clear":
      return "Clear filters";
  }
}

/** "A", "A and B", "A, B and C". */
function listOf(names: string[]): string {
  return names.length <= 1
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

function EmptyStateLink({
  href,
  children,
}: {
  href: string;
  children: string;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      className="mt-5 inline-block rounded-md border border-gold/60 px-4 py-2 text-sm font-medium text-gold transition-colors hover:bg-gold hover:text-background"
    >
      {children}
    </Link>
  );
}
