import type { FilmSummary } from "@/domain/listings";

/**
 * A film poster. For now it's a typographic placeholder (no image files and no
 * copyright questions). In Phase 5 this component will show the TMDB poster
 * when `posterPath` is set. Its props stay the same, so pages won't change.
 *
 * It fills the width of its container. At small sizes (mobile) it shows the
 * title's initial; from the sm breakpoint, the full title and year.
 *
 * Decorative: the film title is always shown as text next to it, so screen
 * readers skip the poster.
 */
export function FilmPoster({
  film,
  className = "",
}: {
  film: Pick<FilmSummary, "title" | "releaseYear">;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={`flex aspect-[2/3] w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-md border border-line bg-background p-2 text-center ${className}`}
    >
      <span className="h-px w-5 bg-gold/60 sm:w-6" />
      <span className="font-display text-2xl text-foreground/90 sm:hidden">
        {posterInitial(film.title)}
      </span>
      <span className="line-clamp-4 hidden font-display text-sm leading-snug text-foreground/90 sm:block">
        {film.title}
      </span>
      {film.releaseYear && (
        <span className="hidden text-[10px] tracking-widest text-muted sm:block">
          {film.releaseYear}
        </span>
      )}
    </div>
  );
}

/** "The Godfather" → "G", "Dune: Part Two" → "D". */
function posterInitial(title: string): string {
  return title
    .replace(/^(the|a|an)\s+/i, "")
    .charAt(0)
    .toUpperCase();
}
