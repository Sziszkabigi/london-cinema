import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DateSelector } from "@/components/listings/date-selector";
import { ActiveFilters } from "@/components/listings/filter-chips";
import { FilmListingCard } from "@/components/listings/film-listing-card";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { browsingWindow, type DateRange, rangeEnd } from "@/domain/date-range";
import { describeDay, shortDate } from "@/domain/display";
import { londonDateOf } from "@/domain/london-time";
import {
  hasActiveListingFilters,
  type ListingFilters,
  listingFiltersHref,
  parseListingFilters,
} from "@/domain/listing-filters";
import {
  canonicalRedirect,
  cinemaPageFilters,
  cinemaPageHref,
  clearFiltersHref,
  filmHref,
  filterChips,
} from "@/domain/listing-links";
import { isSlug } from "@/domain/slug";
import { chainLabel, mapUrl, venueLocationLine } from "@/domain/venues";
import { getVenueBySlug, hasFreshListings } from "@/queries/cinemas";
import { getNextScreeningDate, getWhatsOn } from "@/queries/whats-on";

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/cinemas/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  // getVenueBySlug is cached per request, so the page below reuses this result.
  const venue = isSlug(slug) ? await getVenueBySlug(slug) : null;
  if (!venue) return { title: "Cinema not found" };
  const filters = cinemaPageFilters(
    parseListingFilters(await searchParams, londonDateOf(new Date())),
  );
  return {
    title: venue.name,
    description: `Showtimes at ${venue.name}, ${venue.address}.`,
    // Dated and filtered versions are near-duplicates of the plain page:
    // keep them out of search engines, but let crawlers follow links.
    ...(filters.date !== londonDateOf(new Date()) ||
    hasActiveListingFilters(filters)
      ? { robots: { index: false, follow: true } }
      : {}),
  };
}

/**
 * A cinema's details and its films and showtimes for the selected date,
 * optionally narrowed by time of day and format (carried from What's on,
 * shown as removable chips). Rendered completely before it's sent (no
 * streaming), so it works without JavaScript. Reading `searchParams` makes
 * this render per request.
 */
export default async function CinemaPage({
  params,
  searchParams,
}: PageProps<"/cinemas/[slug]">) {
  const { slug } = await params;
  // Decide "not found" BEFORE anything is sent, so the response is a real 404.
  // (Once streaming starts, the status is fixed at 200.) Junk slugs are a 404
  // without touching the database.
  if (!isSlug(slug)) notFound();
  const venue = await getVenueBySlug(slug);
  if (!venue) notFound();

  const now = new Date();
  const today = londonDateOf(now);
  // Only what this page uses (date, time, format); anything else is dropped
  // by the canonical redirect, which keeps standard UTM parameters.
  const raw = await searchParams;
  // Selectable: the seven-day browsing window (date-range.ts).
  const range = browsingWindow(today);
  const filters = cinemaPageFilters(parseListingFilters(raw, today, range));
  const path = `/cinemas/${venue.slug}`;
  const target = canonicalRedirect(
    path,
    raw,
    listingFiltersHref(filters, today, path),
  );
  if (target) redirect(target);
  const location = venueLocationLine(venue);
  const chips = filterChips(filters, {
    path,
    today,
    kinds: ["time", "format"],
  });

  return (
    <Container className="space-y-10 py-10 sm:py-14">
      <Link
        href="/cinemas"
        className="inline-block text-sm text-muted transition-colors hover:text-gold"
      >
        <span aria-hidden>←</span> Cinemas
      </Link>

      <header className="space-y-4">
        <div className="space-y-2">
          <p className="text-xs font-medium tracking-wider text-gold uppercase">
            {chainLabel(venue.chain)}
          </p>
          <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
            {venue.name}
          </h1>
        </div>
        <address className="space-y-0.5 text-base text-muted not-italic">
          {location && <p className="text-foreground/85">{location}</p>}
          <p>{venue.address}</p>
        </address>
        <ul className="flex flex-wrap gap-3">
          <li>
            <ExternalLink href={mapUrl(venue)} label="View on map" />
          </li>
          {venue.websiteUrl && (
            <li>
              <ExternalLink href={venue.websiteUrl} label="Cinema website" />
            </li>
          )}
        </ul>
      </header>

      <div className="space-y-5">
        <DateSelector
          selectedDate={filters.date}
          today={today}
          range={range}
          // Changing the date keeps the time and format.
          hrefForDate={(d) =>
            cinemaPageHref(venue.slug, { ...filters, date: d }, today)
          }
        />
        <ActiveFilters
          chips={chips}
          label="Active filters"
          clearHref={clearFiltersHref(filters, today, path)}
        />
      </div>

      <VenueListings
        venue={{ id: venue.id, slug: venue.slug, name: venue.name }}
        filters={filters}
        today={today}
        range={range}
        now={now}
      />
    </Container>
  );
}

async function VenueListings({
  venue,
  filters,
  today,
  range,
  now,
}: {
  venue: { id: number; slug: string; name: string };
  filters: ListingFilters;
  today: string;
  range: DateRange;
  now: Date;
}) {
  const { date } = filters;
  const filtered = hasActiveListingFilters(filters);
  // Reuse the What's on query, filtered to this cinema: same date handling,
  // same "hide started screenings", same time and format filters, same
  // grouping.
  const [listings, fresh] = await Promise.all([
    getWhatsOn({ ...filters, cinemas: [venue.slug] }, now),
    hasFreshListings(venue.id, now),
  ]);
  const showtimeCount = listings.reduce((n, l) => n + l.showtimeCount, 0);
  const day = describeDay(date, today);

  // For the empty state: the next date this cinema has screenings matching
  // the time and format, offered as a link (never an automatic jump).
  let nextDate: string | null = null;
  if (listings.length === 0 && fresh) {
    const next = await getNextScreeningDate(
      { ...filters, cinemas: [venue.slug] },
      now,
      rangeEnd(range),
    );
    if (next && next <= range.last) nextDate = next;
  }

  return (
    <section aria-labelledby="day-heading" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="day-heading" className="font-display text-2xl">
          {day.label}
          {day.label !== day.fullLabel && (
            <span className="ml-2 font-sans text-sm text-muted">
              {day.fullLabel}
            </span>
          )}
        </h2>
        {listings.length > 0 && (
          <p className="text-sm text-muted">
            {listings.length} {listings.length === 1 ? "film" : "films"} ·{" "}
            {showtimeCount} {showtimeCount === 1 ? "showtime" : "showtimes"}
          </p>
        )}
      </div>

      {!fresh ? (
        // Stale (ADR 0003, decision 8): don't claim nothing is on.
        <EmptyState title="Listings temporarily unavailable">
          <p>
            We couldn&apos;t update {venue.name}&apos;s listings recently, so
            we&apos;re not showing times that may be out of date. Please check
            the cinema&apos;s own website.
          </p>
        </EmptyState>
      ) : listings.length === 0 && filtered ? (
        <EmptyState title="No screenings match your filters">
          <p>
            {venue.name} has nothing{" "}
            {date === today ? "more today" : "on this day"} at the selected time
            of day or format.{" "}
            {nextDate
              ? `Next matching screenings: ${shortDate(nextDate, today)}.`
              : "No later day in the next 7 days matches them either."}
          </p>
          {nextDate && (
            <Link
              href={cinemaPageHref(
                venue.slug,
                { ...filters, date: nextDate },
                today,
              )}
              scroll={false}
              className="mt-5 mr-3 inline-block rounded-md border border-gold/60 px-4 py-2 text-sm font-medium text-gold transition-colors hover:bg-gold hover:text-background"
            >
              {`Next screenings: ${shortDate(nextDate, today)}`}
            </Link>
          )}
          <Link
            href={clearFiltersHref(filters, today, `/cinemas/${venue.slug}`)}
            scroll={false}
            className="mt-5 inline-block rounded-md border border-gold/60 px-4 py-2 text-sm font-medium text-gold transition-colors hover:bg-gold hover:text-background"
          >
            Show all screenings
          </Link>
        </EmptyState>
      ) : listings.length === 0 ? (
        <EmptyState
          title={
            date === today
              ? "No more screenings today"
              : "No screenings on this day"
          }
        >
          <p>
            {nextDate
              ? `${venue.name}'s next screenings are on ${describeDay(nextDate, today).fullLabel}.`
              : `${venue.name} has no other screenings in the next 7 days.`}
          </p>
          {nextDate && (
            <Link
              href={cinemaPageHref(
                venue.slug,
                { ...filters, date: nextDate },
                today,
              )}
              scroll={false}
              className="mt-5 inline-block rounded-md border border-gold/60 px-4 py-2 text-sm font-medium text-gold transition-colors hover:bg-gold hover:text-background"
            >
              See {describeDay(nextDate, today).label}
            </Link>
          )}
        </EmptyState>
      ) : (
        <ol className="space-y-4">
          {listings.map((listing) => (
            <li key={listing.film.slug}>
              <FilmListingCard
                listing={listing}
                variant="venue"
                links={{
                  // The film page with this date, time and format.
                  film: (slug) => filmHref(slug, filters, today),
                }}
              />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** An outbound link that opens in a new tab and says so to screen readers. */
function ExternalLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-sm text-foreground transition-colors hover:border-gold hover:text-gold"
    >
      {label}
      <span aria-hidden>↗</span>
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}
