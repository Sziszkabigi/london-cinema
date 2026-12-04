import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FilmMeta } from "@/components/films/film-meta";
import { FilmPoster } from "@/components/films/film-poster";
import { DateSelector } from "@/components/listings/date-selector";
import { FilterBar } from "@/components/listings/filter-bar";
import { Pagination } from "@/components/listings/pagination";
import { VenueShowtimes } from "@/components/listings/venue-showtimes";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { browsingWindow, type DateRange, rangeEnd } from "@/domain/date-range";
import { describeDay, shortDate } from "@/domain/display";
import {
  hasActiveListingFilters,
  type ListingFilters,
  listingFiltersHref,
  parseListingFilters,
  reconcileSelections,
} from "@/domain/listing-filters";
import {
  canonicalRedirect,
  cinemaPageHref,
  clearFiltersHref,
  dateHref,
  filmHref,
  filmPageFilters,
  pageHref,
  whatsOnHref,
} from "@/domain/listing-links";
import { londonDateOf } from "@/domain/london-time";
import { isSlug } from "@/domain/slug";
import { trackingParams, withTrackingParams } from "@/domain/tracking-params";
import {
  FILM_CINEMAS_PER_PAGE,
  type FilmDayPage,
} from "@/domain/whats-on-page";
import { getFilmBySlug, getFilmDay } from "@/queries/film";
import {
  getNextScreeningDate,
  getListingFilterOptions,
  getVenueRegions,
} from "@/queries/whats-on";

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/films/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  // getFilmBySlug is cached per request, so the page below reuses this result.
  const film = isSlug(slug) ? await getFilmBySlug(slug) : null;
  if (!film) return { title: "Film not found" };
  const today = londonDateOf(new Date());
  const parsed = parseListingFilters(await searchParams, today);
  const filters = filmPageFilters(parsed);
  return {
    title: film.releaseYear
      ? `${film.title} (${film.releaseYear})`
      : film.title,
    description: film.overview ?? undefined,
    // Dated, filtered and paginated versions are near-duplicates of the
    // plain page: keep them out of search engines, but let crawlers follow
    // links.
    ...(filters.date !== today ||
    hasActiveListingFilters(filters) ||
    parsed.page
      ? { robots: { index: false, follow: true } }
      : {}),
  };
}

/**
 * A film's details and its screenings on **one date** (Stage 8 of
 * docs/plans/ui-performance.md): today by default (London time), any day of
 * the seven-day browsing window through the date selector.
 *
 * - Cinemas are ranked by the film's matching screenings that day, then
 *   name, then id: 15 per page, or every selected cinema (no limit).
 * - The same filters as What's on (Area → Cinema → Time → Format, the
 *   shared FilterBar), for this film; selections carried from What's on
 *   (src/domain/listing-links.ts). Pages keep them; a date or filter change
 *   starts at page 1.
 * - Counts cover the whole day; only the page's showtimes are loaded.
 * - An empty day offers the next matching date in the window as a link,
 *   never an automatic jump.
 *
 * Rendered completely before it's sent, so it works without JavaScript.
 * Reading `searchParams` makes it render per request.
 */
export default async function FilmPage({
  params,
  searchParams,
}: PageProps<"/films/[slug]">) {
  const { slug } = await params;
  // Decide "not found" BEFORE anything is sent, so the response is a real 404.
  // Junk slugs are a 404 without touching the database.
  if (!isSlug(slug)) notFound();
  const film = await getFilmBySlug(slug);
  if (!film) notFound();

  const now = new Date();
  const today = londonDateOf(now);
  // Untrusted URL → valid selections this page uses; cinemas that don't
  // exist or lie outside the selected areas are dropped.
  const raw = await searchParams;
  const path = `/films/${film.slug}`;
  const range = browsingWindow(today);
  const { filters: reconciled } = reconcileSelections(
    parseListingFilters(raw, today, range),
    await getVenueRegions(),
  );
  const filters: ListingFilters = {
    ...filmPageFilters(reconciled),
    ...(reconciled.page ? { page: reconciled.page } : {}),
  };
  const target = canonicalRedirect(
    path,
    raw,
    listingFiltersHref(filters, today, path),
  );
  if (target) redirect(target);

  const until = rangeEnd(range);
  // The film's day, and the filter choices for this film on that day.
  const [day, options] = await Promise.all([
    getFilmDay(film.id, filters, now, until),
    getListingFilterOptions(filters, now, film.id),
  ]);
  // A page past the last one: the same date and filters, page 1.
  if (filters.page && filters.page > day.pageCount) {
    redirect(
      withTrackingParams(
        listingFiltersHref({ ...filters, page: undefined }, today, path),
        trackingParams(raw),
      ),
    );
  }
  // Only for an empty day with screenings on another day of the window:
  // the next matching date (a link, never an automatic jump).
  const nextDate =
    day.totals.cinemas === 0 && day.daysWithScreenings > 0
      ? await getNextScreeningDate(filters, now, until, film.id)
      : null;

  return (
    <Container className="space-y-12 py-10 sm:py-14">
      <article className="space-y-12">
        <Link
          href={whatsOnHref(filters, today)}
          className="inline-block text-sm text-muted transition-colors hover:text-gold"
        >
          <span aria-hidden>←</span> What&apos;s on
        </Link>

        {/* Film header. Mobile: poster and title side by side, overview
            below at full width. sm and up: poster in its own column. */}
        <header className="grid grid-cols-[7rem_1fr] gap-x-5 gap-y-6 sm:grid-cols-[11rem_1fr] sm:gap-x-8 lg:grid-cols-[13rem_1fr]">
          <FilmPoster film={film} size="large" className="sm:row-span-2" />
          <div className="space-y-3 self-center sm:self-end">
            <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight sm:text-5xl">
              {film.title}
            </h1>
            <FilmMeta film={film} />
          </div>
          {film.overview && (
            <p className="col-span-2 max-w-2xl text-base leading-relaxed text-foreground/85 sm:col-span-1 sm:col-start-2 sm:self-start sm:text-lg">
              {film.overview}
            </p>
          )}
        </header>

        <section aria-labelledby="day-heading" className="space-y-6">
          <div className="space-y-5">
            <DateSelector
              selectedDate={filters.date}
              today={today}
              range={range}
              // Another date keeps the filters and starts at page 1.
              hrefForDate={(date) =>
                filmHref(film.slug, { ...filters, date }, today)
              }
            />
            {/* The same filters as What's on (Area → Cinema → Time →
                Format), here for this film: changes keep the date and start
                again at page 1. */}
            <FilterBar
              filters={filters}
              today={today}
              options={options}
              path={path}
            />
          </div>

          <Day
            filmSlug={film.slug}
            filmTitle={film.title}
            filters={filters}
            today={today}
            range={range}
            day={day}
            nextDate={nextDate}
          />
        </section>
      </article>
    </Container>
  );
}

function Day({
  filmSlug,
  filmTitle,
  filters,
  today,
  range,
  day,
  nextDate,
}: {
  filmSlug: string;
  filmTitle: string;
  filters: ListingFilters;
  today: string;
  range: DateRange;
  day: FilmDayPage;
  nextDate: string | null;
}) {
  const path = `/films/${filmSlug}`;
  const { label, fullLabel } = describeDay(filters.date, today);
  const filtered = hasActiveListingFilters(filters);
  const showAllHref = clearFiltersHref(filters, today, path);
  const { cinemas, showtimes } = day.totals;

  return (
    // Inert while a desktop filter dropdown floats over it (FilterBar).
    <div data-dropdown-underlay className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-3">
        <h2 id="day-heading" className="font-display text-2xl">
          {label}
          {label !== fullLabel && (
            <span className="ml-2 font-sans text-sm text-muted">
              {fullLabel}
            </span>
          )}
        </h2>
        <Link
          // What's on that day, with the same selections.
          href={dateHref(filters, filters.date, today)}
          className="text-sm text-muted transition-colors hover:text-gold"
        >
          All films on this day <span aria-hidden>→</span>
        </Link>
      </div>

      {cinemas > 0 ? (
        <>
          <p className="text-sm text-muted">
            {cinemas} {cinemas === 1 ? "cinema" : "cinemas"} · {showtimes}{" "}
            {showtimes === 1 ? "showtime" : "showtimes"} · on{" "}
            {day.daysWithScreenings} of the next 7 days
          </p>
          <div className="divide-y divide-line rounded-lg border border-line bg-surface px-4 sm:px-6">
            {day.venues.map(({ venue, showtimes: times }) => (
              <VenueShowtimes
                key={venue.slug}
                venue={venue}
                showtimes={times}
                filmTitle={filmTitle}
                cinemaHref={cinemaPageHref(venue.slug, filters, today)}
              />
            ))}
          </div>
          <Pagination
            page={day.page}
            pageCount={day.pageCount}
            total={cinemas}
            noun="cinemas"
            perPage={FILM_CINEMAS_PER_PAGE}
            hrefForPage={(page) =>
              pageHref(filmPageFilters(filters), page, today, path)
            }
          />
        </>
      ) : day.daysWithScreenings > 0 ? (
        // Nothing on this date, but on another day of the window.
        <EmptyState
          title={
            filtered
              ? "No screenings match your filters"
              : filters.date === today
                ? "No more screenings today"
                : `Nothing on ${shortDate(filters.date, today)}`
          }
        >
          <p>
            {filtered
              ? `Nothing on ${shortDate(filters.date, today)} with these filters.`
              : `${filmTitle} isn't on ${fullLabel}.`}{" "}
            {!nextDate && "No later day in the next 7 days has screenings."}
          </p>
          {nextDate && nextDate <= range.last && (
            <EmptyStateLink
              href={filmHref(filmSlug, { ...filters, date: nextDate }, today)}
            >
              {`Next screenings: ${shortDate(nextDate, today)}`}
            </EmptyStateLink>
          )}
          {filtered && (
            <EmptyStateLink href={showAllHref}>
              Show all screenings
            </EmptyStateLink>
          )}
        </EmptyState>
      ) : filtered ? (
        <EmptyState title="No screenings match your filters">
          <p>
            {filmTitle} has no screenings in the next 7 days with the selected
            filters.
          </p>
          <EmptyStateLink href={showAllHref}>
            Show all screenings
          </EmptyStateLink>
        </EmptyState>
      ) : (
        <EmptyState title="Not showing in the next 7 days">
          <p>
            {filmTitle} has no screenings at the cinemas we list in the next 7
            days.
          </p>
          <EmptyStateLink href="/">See what&apos;s on today</EmptyStateLink>
        </EmptyState>
      )}
    </div>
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
      scroll={false}
      className="mt-5 mr-3 inline-block rounded-md border border-gold/60 px-4 py-2 text-sm font-medium text-gold transition-colors last:mr-0 hover:bg-gold hover:text-background"
    >
      {children}
    </Link>
  );
}
