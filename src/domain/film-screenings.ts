/**
 * A film's details page: the film itself. Its screenings for one date come
 * from `getFilmDay` (src/queries/film.ts, src/domain/whats-on-page.ts).
 */
import type { FilmSummary } from "./listings";

export type FilmDetails = FilmSummary & {
  overview: string | null;
};
