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
import {
  hasActiveListingFilters,
  type ListingFilterOptions,
  type ListingFilters,
  listingFiltersHref,
  parseListingFilters,
  reconcileSelections,
} from "@/domain/listing-filters";
import {
  canonicalRedirect,
  cinemaPageHref,
  dateHref,
  filmHref,
} from "@/domain/listing-links";
import { browsingWindow, type DateRange, rangeEnd } from "@/domain/date-range";
import { londonDateOf } from "@/domain/london-time";
import {
  getListingFilterOptions,
  getNextScreeningDate,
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
 * arrive hidden and need a script to appear. The two queries run in
 * parallel. Reading `searchParams` makes this page render on every request.
 *
 * Every link carries the selections (src/domain/listing-links.ts): date
 * links and search keep them all; film links carry the date, areas,
 * cinemas, time and format; cinema links the date, time and format.
 */
export default async function WhatsOnPage({ searchParams }: PageProps<"/">) {
  const now = new Date();
  const today = londonDateOf(now);
  // Untrusted URL → a valid selection; then drop cinemas that don't exist
  // or lie outside the selected areas (needs every venue's region).
  const raw = await searchParams;
  // Selectable: the seven-day browsing window (date-range.ts).
  const range = browsingWindow(today);
  const { filters } = reconcileSelections(
    parseListingFilters(raw, today, range),
    await getVenueRegions(),
  );

  // One URL per result set: anything else (a form submitted without
  // JavaScript, reordered or duplicate parameters, invalid or incompatible
  // values, today's date written out) redirects to the canonical URL,
  // keeping standard UTM parameters.
  const target = canonicalRedirect(
    "/",
    raw,
    listingFiltersHref(filters, today),
  );
  if (target) redirect(target);

  const [options, listings] = await Promise.all([
    getListingFilterOptions(filters, now),
    getWhatsOn(filters, now),
  ]);
  // Only for an empty day: the next date with matching screenings, offered
  // as a link (never an automatic jump).
  const nextDate =
    listings.length === 0
      ? await getNextScreeningDate(filters, now, rangeEnd(range))
      : null;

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
          range={range}
          // Changing the date keeps every selection.
          hrefForDate={(date) => dateHref(filters, date, today)}
        />
        <FilterBar filters={filters} today={today} options={options} />
      </div>

      <Results
        filters={filters}
        today={today}
        range={range}
        options={options}
        listings={listings}
        nextDate={nextDate}
      />
    </Container>
  );
}

function Results({
  filters,
  today,
  range,
  options,
  listings,
  nextDate,
}: {
  filters: ListingFilters;
  today: string;
  range: DateRange;
  options: ListingFilterOptions;
  listings: Awaited<ReturnType<typeof getWhatsOn>>;
  nextDate: string | null;
}) {
  const showtimeCount = listings.reduce((n, l) => n + l.showtimeCount, 0);
  const day = describeDay(filters.date, today);
  const links = {
    film: (slug: string) => filmHref(slug, filters, today),
    cinema: (slug: string) => cinemaPageHref(slug, filters, today),
  };
  // Selected cinemas with nothing at all that day, for the empty state.
  const idleCinemas = options.cinemas
    .filter((c) => filters.cinemas.includes(c.slug) && !c.hasScreenings)
    .map((c) => c.name);

  return (
    <section
      aria-labelledby="results-heading"
      // Inert while a desktop filter dropdown floats over it (FilterBar).
      data-dropdown-underlay
      className="space-y-4"
    >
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
        <WhatsOnEmptyState
          filters={filters}
          today={today}
          lastDate={range.last}
          nextDate={nextDate}
          idleCinemas={idleCinemas}
        />
      ) : (
        <ol className="space-y-4">
          {listings.map((listing) => (
            <li key={listing.film.slug}>
              <FilmListingCard listing={listing} links={links} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
