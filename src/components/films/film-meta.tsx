import { Fragment } from "react";
import { formatRuntime } from "@/domain/display";
import type { FilmSummary } from "@/domain/listings";

/**
 * "2024 · 2h 46m · [12A]": only the details we have are shown. Styles:
 * `.film-meta` and `.film-cert` in globals.css. The parts and separators
 * sit directly in the row (its gap spaces them), with no wrapper each.
 */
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
    <p className="film-meta">
      {parts.map((part, i) => (
        <Fragment key={part}>
          {i > 0 && <span aria-hidden>·</span>}
          {part}
        </Fragment>
      ))}
      {film.certificate && (
        <span
          title={`BBFC certificate ${film.certificate}`}
          className="film-cert"
        >
          <span className="sr-only">Certificate </span>
          {film.certificate}
        </span>
      )}
    </p>
  );
}
