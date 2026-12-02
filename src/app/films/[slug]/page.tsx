import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FilmMeta } from "@/components/films/film-meta";
import { FilmPoster } from "@/components/films/film-poster";
import { ActiveFilters } from "@/components/listings/filter-chips";
import { VenueShowtimes } from "@/components/listings/venue-showtimes";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { describeDay } from "@/domain/display";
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
  filmDayId,
  filmPageFilters,
  filterChips,
  whatsOnHref,
} from "@/domain/listing-links";
import { browsingWindow, rangeEnd } from "@/domain/date-range";
import { londonDateOf } from "@/domain/london-time";
import { isSlug } from "@/domain/slug";
import { getFilmBySlug, getUpcomingScreenings } from "@/queries/film";
import { getVenueDirectory, getVenueRegions } from "@/queries/whats-on";

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/films/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  // getFilmBySlug is cached per request, so the page below reuses this result.
  const film = isSlug(slug) ? await getFilmBySlug(slug) : null;
  if (!film) return { title: "Film not found" };
  const today = londonDateOf(new Date());
  const filters = filmPageFilters(
    parseListingFilters(await searchParams, today),
  );
  return {
    title: film.releaseYear
      ? `${film.title} (${film.releaseYear})`
      : film.title,
    description: film.overview ?? undefined,
    // Dated and filtered versions are near-duplicates of the plain page:
    // keep them out of search engines, but let crawlers follow links.
    ...(filters.date !== today || hasActiveListingFilters(filters)
      ? { robots: { index: false, follow: true } }
      : {}),
  };
}

/**
 * A film's details and upcoming screenings, grouped by date, then cinema.
 *
 * Selections carried from What's on (src/domain/listing-links.ts):
 * - areas, cinemas, time and format narrow the screenings, shown as
 *   removable chips with "Show all";
 * - the date is kept for the way back (What's on, "All films on this day")
 *   and links from What's on jump to that day's section. One date at a
 *   time comes with Stage 8 of docs/plans/ui-performance.md.
 *
 * Reading `searchParams` makes this render per request ("upcoming" depends
 * on the current time).
 */
export default async function FilmPage({
  params,
  searchParams,
}: PageProps<"/films/[slug]">) {
  const { slug } = await params;
  // Decide "not found" BEFORE anything is sent, so the response is a real 404.
  // (Once streaming starts, the status is fixed at 200.) Junk slugs are a 404
  // without touching the database.
  if (!isSlug(slug)) notFound();
  const film = await getFilmBySlug(slug);
  if (!film) notFound();

  const now = new Date();
  const today = londonDateOf(now);
  // Untrusted URL → valid selections this page uses; cinemas that don't
  // exist or lie outside the selected areas are dropped.
  const raw = await searchParams;
  const path = `/films/${film.slug}`;
  // The seven-day browsing window (date-range.ts): the dates this page
  // accepts and the screenings it lists.
  const range = browsingWindow(today);
  const { filters: reconciled } = reconcileSelections(
    parseListingFilters(raw, today, range),
    await getVenueRegions(),
  );
  const filters = filmPageFilters(reconciled);
  const target = canonicalRedirect(
    path,
    raw,
    listingFiltersHref(filters, today, path),
  );
  if (target) redirect(target);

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

        {/* Rendered before the page is sent, so it works without JavaScript. */}
        <Screenings
          filmId={film.id}
          filmTitle={film.title}
          filters={filters}
          path={path}
          today={today}
          lastDate={range.last}
          until={rangeEnd(range)}
          now={now}
        />
      </article>
    </Container>
  );
}

async function Screenings({
  filmId,
  filmTitle,
  filters,
  path,
  today,
  lastDate,
  until,
  now,
}: {
  filmId: number;
  filmTitle: string;
  filters: ListingFilters;
  path: string;
  today: string;
  /** The last selectable date on What's on. */
  lastDate: string;
  /** The end of the browsing window: later screenings aren't listed. */
  until: Date;
  now: Date;
}) {
  const [days, directory] = await Promise.all([
    getUpcomingScreenings(filmId, now, filters, until),
    getVenueDirectory(),
  ]);
  const filtered = hasActiveListingFilters(filters);
  const chips = filterChips(filters, {
    path,
    today,
    kinds: ["areas", "cinemas", "time", "format"],
    cinemaName: new Map([...directory].map(([slug, v]) => [slug, v.name])),
    regionOf: new Map([...directory].map(([slug, v]) => [slug, v.region])),
  });
  const showAllHref = clearFiltersHref(filters, today, path);
  const cinemaCount = new Set(
    days.flatMap((d) => d.venues.map((v) => v.venue.slug)),
  ).size;

  return (
    <section aria-labelledby="screenings-heading" className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-3">
        <h2 id="screenings-heading" className="font-display text-2xl">
          Screenings in the next 7 days
        </h2>
        {days.length > 0 && (
          <p className="text-sm text-muted">
            {cinemaCount} {cinemaCount === 1 ? "cinema" : "cinemas"} ·{" "}
            {days.length} {days.length === 1 ? "day" : "days"}
          </p>
        )}
      </div>

      <ActiveFilters
        chips={chips}
        label="Active filters"
        clearHref={showAllHref}
      />

      {days.length === 0 && filtered ? (
        <EmptyState title="No screenings match your filters">
          <p>
            {filmTitle} has no screenings in the next 7 days with the selected
            filters.
          </p>
          <Link
            href={showAllHref}
            scroll={false}
            className="mt-5 inline-block rounded-md border border-gold/60 px-4 py-2 text-sm font-medium text-gold transition-colors hover:bg-gold hover:text-background"
          >
            Show all screenings
          </Link>
        </EmptyState>
      ) : days.length === 0 ? (
        <EmptyState title="Not showing in the next 7 days">
          <p>
            {filmTitle} has no screenings at the cinemas we list in the next 7
            days.
          </p>
          <Link
            href="/"
            className="mt-5 inline-block rounded-md border border-gold/60 px-4 py-2 text-sm font-medium text-gold transition-colors hover:bg-gold hover:text-background"
          >
            See what&apos;s on today
          </Link>
        </EmptyState>
      ) : (
        <ol className="space-y-8">
          {days.map((day) => {
            const { label, fullLabel } = describeDay(day.date, today);
            const headingId = filmDayId(day.date);
            return (
              <li key={day.date}>
                <section aria-labelledby={headingId} className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <h3
                      id={headingId}
                      className="font-display text-xl text-foreground"
                    >
                      {label}
                      {label !== fullLabel && (
                        <span className="ml-2 font-sans text-sm text-muted">
                          {fullLabel}
                        </span>
                      )}
                    </h3>
                    {day.date <= lastDate && (
                      <Link
                        // What's on that day, with the same selections.
                        href={dateHref(filters, day.date, today)}
                        className="text-sm text-muted transition-colors hover:text-gold"
                      >
                        All films on this day <span aria-hidden>→</span>
                      </Link>
                    )}
                  </div>
                  <div className="divide-y divide-line rounded-lg border border-line bg-surface px-4 sm:px-6">
                    {day.venues.map(({ venue, showtimes }) => (
                      <VenueShowtimes
                        key={venue.slug}
                        venue={venue}
                        showtimes={showtimes}
                        filmTitle={filmTitle}
                        cinemaHref={cinemaPageHref(
                          venue.slug,
                          { ...filters, date: day.date },
                          today,
                        )}
                      />
                    ))}
                  </div>
                </section>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
