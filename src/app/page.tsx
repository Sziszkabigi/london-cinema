import { DateSelector } from "@/components/listings/date-selector";
import { FilmListingCard } from "@/components/listings/film-listing-card";
import { FilterBar } from "@/components/listings/filter-bar";
import { SearchBar } from "@/components/listings/search-bar";
import { WhatsOnEmptyState } from "@/components/listings/whats-on-empty-state";
import { Container } from "@/components/ui/container";
import { PageHeading } from "@/components/ui/page-heading";
import { dayOptions } from "@/domain/display";
import { londonDateOf } from "@/domain/london-time";
import { parseWhatsOnFilters, whatsOnHref } from "@/domain/whats-on-filters";
import { getWhatsOn, getWhatsOnFilterOptions } from "@/queries/whats-on";

/**
 * "What's on": a Server Component. It reads the URL, queries the database
 * directly on the server, and sends finished HTML, with no JavaScript needed
 * for the listings themselves.
 *
 * Reading `searchParams` (and "now") makes this page render on every request,
 * which is what we want: listings depend on the date, filters and current time.
 */
export default async function WhatsOnPage({ searchParams }: PageProps<"/">) {
  const now = new Date();
  const today = londonDateOf(now);
  const filters = parseWhatsOnFilters(await searchParams, today);
  // Independent queries, so they run in parallel.
  const [listings, filterOptions] = await Promise.all([
    getWhatsOn(filters, now),
    getWhatsOnFilterOptions(filters, now),
  ]);

  const selectedDay = dayOptions(filters.date, 1)[0];
  const showtimeCount = listings.reduce((n, l) => n + l.showtimeCount, 0);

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
        <FilterBar filters={filters} today={today} options={filterOptions} />
      </div>

      <section aria-labelledby="results-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="results-heading" className="font-display text-2xl">
            {filters.date === today ? "Today" : selectedDay.fullLabel}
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
    </Container>
  );
}
