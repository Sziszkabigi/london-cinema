import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FilmSearch } from "@/components/films/film-search";
import { FilmShowingCard } from "@/components/films/film-showing-card";
import { Pagination } from "@/components/listings/pagination";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeading } from "@/components/ui/page-heading";
import { browsingWindow, rangeEnd } from "@/domain/date-range";
import { FILMS_LIST_PER_PAGE, type FilmsListPage } from "@/domain/films-list";
import {
  canonicalRedirect,
  filmsListHref,
  parseFilmsList,
} from "@/domain/listing-links";
import { londonDateOf } from "@/domain/london-time";
import { trackingParams, withTrackingParams } from "@/domain/tracking-params";
import { getFilmsListPage } from "@/queries/films";

const DESCRIPTION =
  "Every film showing across London's cinemas, from new releases to classics.";

export async function generateMetadata({
  searchParams,
}: PageProps<"/films">): Promise<Metadata> {
  const { q, page } = parseFilmsList(await searchParams);
  return {
    title: "Films",
    description: DESCRIPTION,
    // Search results and later pages are near-duplicates of this page: keep
    // them out of search engines, but let crawlers follow their links (every
    // film page stays reachable through the page links).
    ...((q || page) && { robots: { index: false, follow: true } }),
  };
}

/**
 * Every film with screenings in the seven-day window, alphabetically, 48
 * per page (Stage 9), with a title search. Rendered completely before it's
 * sent, so it works without JavaScript. Reading `searchParams` makes this
 * render per request.
 *
 * URLs: `/films`, `/films?q=dune`, `/films?page=2`, `/films?q=the&page=2`.
 * Anything else (an empty search, page 1 written out, an invalid page,
 * unknown or reordered parameters) redirects to the canonical URL, keeping
 * standard UTM parameters; a page past the last one redirects to page 1.
 */
export default async function FilmsPage({ searchParams }: PageProps<"/films">) {
  const raw = await searchParams;
  const selection = parseFilmsList(raw);
  const target = canonicalRedirect("/films", raw, filmsListHref(selection));
  if (target) redirect(target);

  const now = new Date();
  const today = londonDateOf(now);
  // Films showing in the seven-day browsing window (date-range.ts).
  const results = await getFilmsListPage(
    selection,
    now,
    rangeEnd(browsingWindow(today)),
  );
  // A page past the last one (e.g. an old link after listings changed):
  // page 1 of the same search, keeping UTM parameters.
  if (selection.page && selection.page > results.pageCount) {
    redirect(
      withTrackingParams(
        filmsListHref({ q: selection.q }),
        trackingParams(raw),
      ),
    );
  }

  return (
    <Container className="space-y-8 py-10 sm:py-14">
      <PageHeading
        title="Films"
        intro="Everything showing across London, from new releases to classics."
      />
      <FilmSearch q={selection.q} />
      <FilmsList q={selection.q} results={results} today={today} />
    </Container>
  );
}

function FilmsList({
  q,
  results,
  today,
}: {
  q?: string;
  results: FilmsListPage;
  today: string;
}) {
  const { films, total } = results;

  return (
    <section aria-labelledby="films-heading" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="films-heading" className="sr-only">
          {q ? `Films matching “${q}”` : "All films"}
        </h2>
        <p className="text-sm text-muted" aria-live="polite">
          {q
            ? `${total} ${total === 1 ? "film matches" : "films match"} “${q}”`
            : `${total} ${total === 1 ? "film" : "films"} showing`}
        </p>
        {q && (
          <Link
            href={filmsListHref({})}
            scroll={false}
            className="text-sm text-muted underline decoration-line underline-offset-4 transition-colors hover:text-gold"
          >
            Clear search
          </Link>
        )}
      </div>

      {films.length === 0 ? (
        q ? (
          <EmptyState title="No films match your search">
            <p>Check the spelling, or try part of the title.</p>
          </EmptyState>
        ) : (
          <EmptyState title="No films showing">
            <p>There are no screenings listed in the next 7 days.</p>
          </EmptyState>
        )
      ) : (
        <>
          <ul className="grid gap-4 md:grid-cols-2">
            {films.map((showing) => (
              <li key={showing.film.slug}>
                <FilmShowingCard showing={showing} today={today} />
              </li>
            ))}
          </ul>
          <Pagination
            page={results.page}
            pageCount={results.pageCount}
            total={total}
            perPage={FILMS_LIST_PER_PAGE}
            hrefForPage={(page) => filmsListHref({ q, page })}
          />
        </>
      )}
    </section>
  );
}
