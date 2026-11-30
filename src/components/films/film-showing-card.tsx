import Link from "next/link";
import { formatShortDayTime } from "@/domain/display";
import type { FilmShowing } from "@/domain/films-list";
import { FilmMeta } from "./film-meta";
import { FilmPoster } from "./film-poster";

/**
 * A film on the Films page: poster, title, details, its next screening and
 * how many cinemas show it. The title links to the film's page.
 */
export function FilmShowingCard({
  showing,
  today,
}: {
  showing: FilmShowing;
  today: string;
}) {
  const { film, next, cinemaCount } = showing;
  const href = `/films/${film.slug}`;

  return (
    <article className="flex h-full gap-4 rounded-lg border border-line bg-surface p-4 transition-colors hover:border-foreground/20 sm:gap-5">
      {/* Decorative duplicate of the title link: out of the tab order
          (tabIndex -1) and hidden from screen readers (aria-hidden), so it
          isn't listed as an unnamed link. Mouse users can still click it. */}
      <Link
        href={href}
        tabIndex={-1}
        aria-hidden
        className="w-16 shrink-0 sm:w-20"
      >
        <FilmPoster film={film} />
      </Link>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="space-y-1">
          {/* h3: the cards sit under the list's h2 heading. */}
          <h3 className="font-display text-xl leading-tight font-semibold">
            <Link href={href} className="transition-colors hover:text-gold">
              {film.title}
            </Link>
          </h3>
          <FilmMeta film={film} />
        </div>
        <dl className="space-y-0.5 text-sm">
          <div className="flex flex-wrap gap-x-1.5">
            <dt className="text-muted">Next:</dt>
            <dd>
              <time dateTime={next.startsAt.toISOString()}>
                {formatShortDayTime(next.startsAt, today)}
              </time>{" "}
              <span className="text-muted">· {next.venueName}</span>
            </dd>
          </div>
          <div className="flex gap-x-1.5">
            <dt className="sr-only">Cinemas:</dt>
            <dd className="text-muted">
              Showing at {cinemaCount}{" "}
              {cinemaCount === 1 ? "cinema" : "cinemas"}
            </dd>
          </div>
        </dl>
      </div>
    </article>
  );
}
