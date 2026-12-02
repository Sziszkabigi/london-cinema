import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { addDays } from "@/domain/london-time";
import {
  clearAllFilters,
  hasActiveListingFilters,
  type ListingFilters,
  listingFiltersHref,
} from "@/domain/listing-filters";

/** Explains why nothing is showing, with the most useful next step. */
export function WhatsOnEmptyState({
  filters,
  today,
}: {
  filters: ListingFilters;
  today: string;
}) {
  if (hasActiveListingFilters(filters)) {
    return (
      <EmptyState title="No screenings match your filters">
        <p>Try a different day, or remove some filters.</p>
        <EmptyStateLink
          href={listingFiltersHref(clearAllFilters(filters), today)}
        >
          Clear filters
        </EmptyStateLink>
      </EmptyState>
    );
  }

  if (filters.date === today) {
    return (
      <EmptyState title="That's all for today">
        <p>Today&apos;s remaining screenings have started.</p>
        <EmptyStateLink
          href={listingFiltersHref(
            { date: addDays(today, 1), areas: [], cinemas: [] },
            today,
          )}
        >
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
      className="mt-5 inline-block rounded-md border border-gold/60 px-4 py-2 text-sm font-medium text-gold transition-colors hover:bg-gold hover:text-background"
    >
      {children}
    </Link>
  );
}
