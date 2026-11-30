import type { FilmSummary } from "@/domain/listings";

/**
 * A film poster. For now it's a typographic placeholder (no image files and no
 * copyright questions). In Phase 5 this component will show the TMDB poster
 * when `posterPath` is set. Its props stay the same, so pages won't change.
 *
 * It fills the width of its container.
 * - `size="small"` (listing cards): on mobile, where it's tiny, it shows the
 *   title's initial; from the sm breakpoint, the full title and year.
 * - `size="large"` (film page): the full title and year at every size.
 *
 * Decorative: the film title is always shown as text next to it, so screen
 * readers skip the poster.
 */
export function FilmPoster({
  film,
  size = "small",
  className = "",
}: {
  film: Pick<FilmSummary, "title" | "releaseYear">;
  size?: "small" | "large";
  className?: string;
}) {
  const isLarge = size === "large";
  // Classes for the title and year: always visible when large, otherwise
  // only from sm up.
  const fullDetails = isLarge ? "block" : "hidden sm:block";

  return (
    <div
      aria-hidden
      className={`flex aspect-[2/3] w-full flex-col items-center justify-center overflow-hidden rounded-md border border-line bg-background text-center ${
        isLarge ? "gap-3 p-4" : "gap-2 p-2"
      } ${className}`}
    >
      <span className={`h-px bg-gold/60 ${isLarge ? "w-10" : "w-5 sm:w-6"}`} />
      {!isLarge && (
        <span className="font-display text-2xl text-foreground/90 sm:hidden">
          {posterInitial(film.title)}
        </span>
      )}
      <span
        className={`line-clamp-4 font-display leading-snug text-foreground/90 ${fullDetails} ${
          isLarge ? "text-lg sm:text-2xl" : "text-sm"
        }`}
      >
        {film.title}
      </span>
      {film.releaseYear && (
        <span
          className={`tracking-widest text-muted ${fullDetails} ${
            isLarge ? "text-xs" : "text-[10px]"
          }`}
        >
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
