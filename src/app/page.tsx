import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DateSelector } from "@/components/listings/date-selector";
import { FilmListingCard } from "@/components/listings/film-listing-card";
import { FilterBar } from "@/components/listings/filter-bar";
import { SearchBar } from "@/components/listings/search-bar";
import { WhatsOnEmptyState } from "@/components/listings/whats-on-empty-state";
import { Container } from "@/components/ui/container";
import { PageHeading } from "@/components/ui/page-heading";
import { describeDay } from "@/domain/display";
import { londonDateOf } from "@/domain/london-time";
import {
  all,
  hasActiveListingFilters,
  type ListingFilters,
  listingFiltersHref,
  parseListingFilters,
  reconcileSelections,
} from "@/domain/listing-filters";
import { trackingParams, withTrackingParams } from "@/domain/tracking-params";
import type { RawSearchParams } from "@/domain/whats-on-filters";
import {
  getListingFilterOptions,
  getVenueRegions,
  getWhatsOn,
} from "@/queries/whats-on";

export async function generateMetadata({
  searchParams,
}: PageProps<"/">): Promise<Metadata> {
  const filters = parseListingFilters(
    await searchParams,
    londonDateOf(new Date()),
  );
  // Search, filter and page combinations are endless near-duplicates of this
  // page: keep them out of search engines, but let crawlers follow links.
  return hasActiveListingFilters(filters) || filters.page
    ? { robots: { index: false, follow: true } }
    : {};
}

/**
 * "What's on": a Server Component. It reads the URL, queries the database
 * directly on the server, and sends finished HTML, with no JavaScript needed
 * for the listings themselves.
 *
 * The whole page is rendered before it's sent (no <Suspense> streaming), so
 * the filters and listings work without JavaScript: streamed content would
 * arrive hidden and need a script to appear. The two queries still run in
 * parallel. Reading `searchParams` makes this page render on every request.
 */
export default async function WhatsOnPage({ searchParams }: PageProps<"/">) {
  const now = new Date();
  const today = londonDateOf(now);
  // Untrusted URL → a valid selection; then drop cinemas that don't exist
  // or lie outside the selected areas (needs every venue's region).
  const raw = await searchParams;
  const { filters } = reconcileSelections(
    parseListingFilters(raw, today),
    await getVenueRegions(),
  );

  // One URL per result set: anything else (a form submitted without
  // JavaScript, reordered or duplicate parameters, invalid or incompatible
  // values, today's date written out) redirects to the canonical URL.
  // Standard UTM parameters are kept, after the filters (they never affect
  // the filters, and the canonical URL itself never includes them).
  // Loop-free: the target parses back to the same filters and parameters.
  const target = withTrackingParams(
    listingFiltersHref(filters, today),
    trackingParams(raw),
  );
  if (requestedHref(raw) !== target) redirect(target);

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
          hrefForDate={(date) =>
            listingFiltersHref({ ...filters, date, page: undefined }, today)
          }
        />
        <Filters filters={filters} today={today} now={now} />
      </div>

      <Results filters={filters} today={today} now={now} />
    </Container>
  );
}

/** The requested URL, rebuilt from its parameters (in the order received). */
function requestedHref(raw: RawSearchParams): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(raw)) {
    for (const v of all(value)) params.append(name, v);
  }
  const query = params.toString();
  return query ? `/?${query}` : "/";
}

async function Filters({
  filters,
  today,
  now,
}: {
  filters: ListingFilters;
  today: string;
  now: Date;
}) {
  const options = await getListingFilterOptions(filters, now);
  return <FilterBar filters={filters} today={today} options={options} />;
}

async function Results({
  filters,
  today,
  now,
}: {
  filters: ListingFilters;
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
