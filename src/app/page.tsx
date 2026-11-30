import type { Metadata } from "next";
import { Suspense } from "react";
import { DateSelector } from "@/components/listings/date-selector";
import { FilmListingCard } from "@/components/listings/film-listing-card";
import { FilterBar } from "@/components/listings/filter-bar";
import { ListingsSkeleton } from "@/components/listings/listings-skeleton";
import { SearchBar } from "@/components/listings/search-bar";
import { WhatsOnEmptyState } from "@/components/listings/whats-on-empty-state";
import { Container } from "@/components/ui/container";
import { PageHeading } from "@/components/ui/page-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { describeDay } from "@/domain/display";
import { londonDateOf } from "@/domain/london-time";
import {
  hasActiveFilters,
  parseWhatsOnFilters,
  whatsOnHref,
  type WhatsOnFilters,
} from "@/domain/whats-on-filters";
import { getWhatsOn, getWhatsOnFilterOptions } from "@/queries/whats-on";

export async function generateMetadata({
  searchParams,
}: PageProps<"/">): Promise<Metadata> {
  const filters = parseWhatsOnFilters(
    await searchParams,
    londonDateOf(new Date()),
  );
  // Search and filter combinations are endless near-duplicates of this page:
  // keep them out of search engines, but let crawlers follow their links.
  return hasActiveFilters(filters)
    ? { robots: { index: false, follow: true } }
    : {};
}

/**
 * "What's on": a Server Component. It reads the URL, queries the database
 * directly on the server, and sends finished HTML, with no JavaScript needed
 * for the listings themselves.
 *
 * The parts that need no database (heading, search, date selector) are sent
 * immediately. Filters and results stream in behind skeletons (<Suspense>).
 * Reading `searchParams` makes this page render on every request.
 */
export default async function WhatsOnPage({ searchParams }: PageProps<"/">) {
  const now = new Date();
  const today = londonDateOf(now);
  const filters = parseWhatsOnFilters(await searchParams, today);

  return (
    <Container className="space-y-8 py-10 sm:py-14">
      <PageHeading
        title="What's on in London"
        intro="Showtimes across London's cinemas, from the big chains to the independents."
      />

      <div className="space-y-5">
        <SearchBar filters={filters} today={today} />
        <DateSelector
          selectedDate={filters.date}
          today={today}
          // Changing the date keeps the other filters.
          hrefForDate={(date) => whatsOnHref({ ...filters, date }, today)}
        />
        <Suspense fallback={<FilterBarSkeleton />}>
          <Filters filters={filters} today={today} now={now} />
        </Suspense>
      </div>

      <Suspense fallback={<ListingsSkeleton />}>
        <Results filters={filters} today={today} now={now} />
      </Suspense>
    </Container>
  );
}

async function Filters({
  filters,
  today,
  now,
}: {
  filters: WhatsOnFilters;
  today: string;
  now: Date;
}) {
  const options = await getWhatsOnFilterOptions(filters, now);
  return <FilterBar filters={filters} today={today} options={options} />;
}

/** Matches the filter bar's shape: a toggle on mobile, four dropdowns from md. */
function FilterBarSkeleton() {
  return (
    <div aria-hidden>
      <Skeleton className="h-10 w-28 md:hidden" />
      <div className="hidden grid-cols-4 gap-3 md:grid">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="space-y-1">
            <Skeleton className="h-3 w-12" />
            <Skeleton className="h-10 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

async function Results({
  filters,
  today,
  now,
}: {
  filters: WhatsOnFilters;
  today: string;
  now: Date;
}) {
  const listings = await getWhatsOn(filters, now);
  const showtimeCount = listings.reduce((n, l) => n + l.showtimeCount, 0);
  const day = describeDay(filters.date, today);

  return (
    <section aria-labelledby="results-heading" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="results-heading" className="font-display text-2xl">
          {day.label}
          {day.label !== day.fullLabel && (
            <span className="ml-2 font-sans text-sm text-muted">
              {day.fullLabel}
            </span>
          )}
        </h2>
        {listings.length > 0 && (
          // Announced politely to screen readers when the results change.
          <p className="text-sm text-muted" aria-live="polite">
            {listings.length} {listings.length === 1 ? "film" : "films"} ·{" "}
            {showtimeCount} {showtimeCount === 1 ? "showtime" : "showtimes"}
          </p>
        )}
      </div>

      {listings.length === 0 ? (
        <WhatsOnEmptyState filters={filters} today={today} />
      ) : (
        <ol className="space-y-4">
          {listings.map((listing) => (
            <li key={listing.film.slug}>
              <FilmListingCard listing={listing} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
