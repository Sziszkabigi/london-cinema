import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { addDays } from "@/domain/london-time";
import {
  hasActiveFilters,
  whatsOnHref,
  type WhatsOnFilters,
} from "@/domain/whats-on-filters";

/** Explains why nothing is showing, with the most useful next step. */
export function WhatsOnEmptyState({
  filters,
  today,
}: {
  filters: WhatsOnFilters;
  today: string;
}) {
  if (hasActiveFilters(filters)) {
    return (
      <EmptyState title="No screenings match your filters">
        <p>Try a different day, or remove some filters.</p>
        <EmptyStateLink href={whatsOnHref({ date: filters.date }, today)}>
          Clear filters
        </EmptyStateLink>
      </EmptyState>
    );
  }

  if (filters.date === today) {
    return (
      <EmptyState title="That's all for today">
        <p>Today&apos;s remaining screenings have started.</p>
        <EmptyStateLink href={whatsOnHref({ date: addDays(today, 1) }, today)}>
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
