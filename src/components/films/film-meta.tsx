import { formatRuntime } from "@/domain/display";
import type { FilmSummary } from "@/domain/listings";

/** "2024 · 2h 46m · [12A]": only the details we have are shown. */
export function FilmMeta({
  film,
}: {
  film: Pick<FilmSummary, "releaseYear" | "runtimeMinutes" | "certificate">;
}) {
  const parts = [
    film.releaseYear?.toString(),
    film.runtimeMinutes ? formatRuntime(film.runtimeMinutes) : undefined,
  ].filter(Boolean);

  if (parts.length === 0 && !film.certificate) return null;

  return (
    <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
      {parts.map((part, i) => (
        <span key={part} className="flex items-center gap-2">
          {i > 0 && <span aria-hidden>·</span>}
          {part}
        </span>
      ))}
      {film.certificate && (
        <span
          title={`BBFC certificate ${film.certificate}`}
          className="rounded border border-line px-1.5 text-xs leading-5 font-medium text-foreground/80"
        >
          <span className="sr-only">Certificate </span>
          {film.certificate}
        </span>
      )}
    </p>
  );
}
