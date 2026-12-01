import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DateSelector } from "@/components/listings/date-selector";
import { FilmListingCard } from "@/components/listings/film-listing-card";
import { ListingsSkeleton } from "@/components/listings/listings-skeleton";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { describeDay } from "@/domain/display";
import { addDays, londonDateOf, londonLocalToUtc } from "@/domain/london-time";
import { isSlug } from "@/domain/slug";
import {
  chainLabel,
  cinemaHref,
  mapUrl,
  venueLocationLine,
} from "@/domain/venues";
import { DATE_RANGE_DAYS, first, parseDate } from "@/domain/whats-on-filters";
import {
  getNextScreeningAt,
  getVenueBySlug,
  hasFreshListings,
} from "@/queries/cinemas";
import { getWhatsOn } from "@/queries/whats-on";

export async function generateMetadata({
  params,
}: PageProps<"/cinemas/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  // getVenueBySlug is cached per request, so the page below reuses this result.
  const venue = isSlug(slug) ? await getVenueBySlug(slug) : null;
  if (!venue) return { title: "Cinema not found" };
  return {
    title: venue.name,
    description: `Showtimes at ${venue.name}, ${venue.address}.`,
  };
}

/**
 * A cinema's details and its films and showtimes for the selected date.
 * The cinema's details and the date selector are sent immediately; the
 * showtimes stream in. Reading `searchParams` makes this render per request.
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
  const date = parseDate(first((await searchParams).date), today);
  const location = venueLocationLine(venue);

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

      <DateSelector
        selectedDate={date}
        today={today}
        hrefForDate={(d) => cinemaHref(venue.slug, d, today)}
      />

      <Suspense fallback={<ListingsSkeleton cards={2} withVenues={false} />}>
        <VenueListings
          venue={{ id: venue.id, slug: venue.slug, name: venue.name }}
          date={date}
          today={today}
          now={now}
        />
      </Suspense>
    </Container>
  );
}

async function VenueListings({
  venue,
  date,
  today,
  now,
}: {
  venue: { id: number; slug: string; name: string };
  date: string;
  today: string;
  now: Date;
}) {
  // Reuse the What's on query, filtered to this cinema: same date handling,
  // same "hide started screenings", same grouping.
  const [listings, fresh] = await Promise.all([
    getWhatsOn({ date, cinema: venue.slug }, now),
    hasFreshListings(venue.id, now),
  ]);
  const showtimeCount = listings.reduce((n, l) => n + l.showtimeCount, 0);
  const day = describeDay(date, today);

  // For the empty state: the next day this cinema has screenings, if it's
  // within the selectable range.
  let nextDate: string | null = null;
  if (listings.length === 0) {
    const endOfDay = londonLocalToUtc(addDays(date, 1), "00:00");
    const next = await getNextScreeningAt(
      venue.id,
      endOfDay > now ? endOfDay : now,
      now,
    );
    const candidate = next ? londonDateOf(next) : null;
    if (candidate && candidate <= addDays(today, DATE_RANGE_DAYS - 1)) {
      nextDate = candidate;
    }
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
              : `${venue.name} has no other screenings listed yet.`}
          </p>
          {nextDate && (
            <Link
              href={cinemaHref(venue.slug, nextDate, today)}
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
              <FilmListingCard listing={listing} variant="venue" />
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
