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
 * Styles: `.poster` and its parts in globals.css (repeated on every card);
 * the short gold rule at the top is the poster's `::before`.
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

  return (
    <div
      aria-hidden
      className={`poster ${isLarge ? "poster-large" : "poster-small"}${className ? ` ${className}` : ""}`}
    >
      {!isLarge && (
        <span className="poster-initial">{posterInitial(film.title)}</span>
      )}
      <span className="poster-title">{film.title}</span>
      {film.releaseYear && (
        <span className="poster-year">{film.releaseYear}</span>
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
