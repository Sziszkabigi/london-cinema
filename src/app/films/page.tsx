import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FilmSearch } from "@/components/films/film-search";
import { FilmShowingCard } from "@/components/films/film-showing-card";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeading } from "@/components/ui/page-heading";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { londonDateOf } from "@/domain/london-time";
import { first, parseSearch } from "@/domain/whats-on-filters";
import { listFilmsShowing } from "@/queries/films";

const DESCRIPTION =
  "Every film showing across London's cinemas, from new releases to classics.";

export async function generateMetadata({
  searchParams,
}: PageProps<"/films">): Promise<Metadata> {
  const q = parseSearch(first((await searchParams).q));
  return {
    title: "Films",
    description: DESCRIPTION,
    // Search result pages are near-duplicates: keep them out of search
    // engines, but let crawlers follow their links.
    ...(q && { robots: { index: false, follow: true } }),
  };
}

/**
 * Every film with upcoming screenings, alphabetically, with a title search.
 * The heading and search box are sent immediately; the list streams in.
 * Reading `searchParams` makes this render per request.
 */
export default async function FilmsPage({ searchParams }: PageProps<"/films">) {
  const q = parseSearch(first((await searchParams).q));

  return (
    <Container className="space-y-8 py-10 sm:py-14">
      <PageHeading
        title="Films"
        intro="Everything showing across London, from new releases to classics."
      />
      <FilmSearch q={q} />
      <Suspense fallback={<FilmsSkeleton />}>
        <FilmsList q={q} />
      </Suspense>
    </Container>
  );
}

async function FilmsList({ q }: { q?: string }) {
  const now = new Date();
  const today = londonDateOf(now);
  const showings = await listFilmsShowing({ q }, now);

  return (
    <section aria-labelledby="films-heading" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="films-heading" className="sr-only">
          {q ? `Films matching “${q}”` : "All films"}
        </h2>
        <p className="text-sm text-muted" aria-live="polite">
          {q
            ? `${showings.length} ${showings.length === 1 ? "film matches" : "films match"} “${q}”`
            : `${showings.length} ${showings.length === 1 ? "film" : "films"} showing`}
        </p>
        {q && (
          <Link
            href="/films"
            scroll={false}
            className="text-sm text-muted underline decoration-line underline-offset-4 transition-colors hover:text-gold"
          >
            Clear search
          </Link>
        )}
      </div>

      {showings.length === 0 ? (
        q ? (
          <EmptyState title="No films match your search">
            <p>Check the spelling, or try part of the title.</p>
          </EmptyState>
        ) : (
          <EmptyState title="No films showing">
            <p>There are no upcoming screenings listed right now.</p>
          </EmptyState>
        )
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {showings.map((showing) => (
            <li key={showing.film.slug}>
              <FilmShowingCard showing={showing} today={today} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Shaped like the film cards: small poster, title, details, next screening. */
function FilmsSkeleton() {
  return (
    <SkeletonRegion label="Loading films…">
      <div className="space-y-4">
        <Skeleton className="h-4 w-28" />
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 6 }, (_, i) => (
            <div
              key={i}
              className="flex gap-4 rounded-lg border border-line bg-surface p-4 sm:gap-5"
            >
              <Skeleton className="aspect-[2/3] w-16 shrink-0 sm:w-20" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-6 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-4 w-3/4" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </SkeletonRegion>
  );
}
