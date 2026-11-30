import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { FilmMeta } from "@/components/films/film-meta";
import { FilmPoster } from "@/components/films/film-poster";
import { ListingsSkeleton } from "@/components/listings/listings-skeleton";
import { VenueShowtimes } from "@/components/listings/venue-showtimes";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { describeDay } from "@/domain/display";
import { addDays, londonDateOf } from "@/domain/london-time";
import { isSlug } from "@/domain/slug";
import { DATE_RANGE_DAYS, whatsOnHref } from "@/domain/whats-on-filters";
import { getFilmBySlug, getUpcomingScreenings } from "@/queries/film";

export async function generateMetadata({
  params,
}: PageProps<"/films/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  // getFilmBySlug is cached per request, so the page below reuses this result.
  const film = isSlug(slug) ? await getFilmBySlug(slug) : null;
  if (!film) return { title: "Film not found" };
  return {
    title: film.releaseYear
      ? `${film.title} (${film.releaseYear})`
      : film.title,
    description: film.overview ?? undefined,
  };
}

/**
 * A film's details and upcoming screenings, grouped by date, then cinema.
 */
export default async function FilmPage({ params }: PageProps<"/films/[slug]">) {
  // Render per request: "upcoming" depends on the current time, which Next.js
  // can't detect from `new Date()` alone. Without this, the page could be
  // rendered once and cached with stale screenings.
  await connection();

  const { slug } = await params;
  // Decide "not found" BEFORE anything is sent, so the response is a real 404.
  // (Once streaming starts, the status is fixed at 200.) Junk slugs are a 404
  // without touching the database.
  if (!isSlug(slug)) notFound();
  const film = await getFilmBySlug(slug);
  if (!film) notFound();

  return (
    <Container className="space-y-12 py-10 sm:py-14">
      <article className="space-y-12">
        <Link
          href="/"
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

        {/* The film header above is sent immediately; screenings stream in. */}
        <Suspense
          fallback={
            <ListingsSkeleton
              cards={2}
              label="Loading screenings…"
              withVenues
            />
          }
        >
          <Screenings filmId={film.id} filmTitle={film.title} />
        </Suspense>
      </article>
    </Container>
  );
}

async function Screenings({
  filmId,
  filmTitle,
}: {
  filmId: number;
  filmTitle: string;
}) {
  const now = new Date();
  const today = londonDateOf(now);
  const days = await getUpcomingScreenings(filmId, now);
  const lastWhatsOnDate = addDays(today, DATE_RANGE_DAYS - 1);
  const cinemaCount = new Set(
    days.flatMap((d) => d.venues.map((v) => v.venue.slug)),
  ).size;

  return (
    <section aria-labelledby="screenings-heading" className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-3">
        <h2 id="screenings-heading" className="font-display text-2xl">
          Upcoming screenings
        </h2>
        {days.length > 0 && (
          <p className="text-sm text-muted">
            {cinemaCount} {cinemaCount === 1 ? "cinema" : "cinemas"} ·{" "}
            {days.length} {days.length === 1 ? "day" : "days"}
          </p>
        )}
      </div>

      {days.length === 0 ? (
        <EmptyState title="No upcoming screenings">
          <p>
            {filmTitle} isn&apos;t currently showing at any of the cinemas we
            list.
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
            const headingId = `day-${day.date}`;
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
                    {day.date <= lastWhatsOnDate && (
                      <Link
                        href={whatsOnHref({ date: day.date }, today)}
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
