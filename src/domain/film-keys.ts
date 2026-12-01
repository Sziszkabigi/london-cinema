/**
 * Film identity keys (ADR 0003, decision 6), stored in `films.identity_key`.
 * One key per film or programme, unique, shared by the seed and ingestion:
 *
 * - `tmdb:<id>`: a film matched to TMDB (e.g. "tmdb:348");
 * - `title:<normalised title>[/<runtime>m]`: an unmatched film, e.g.
 *   "title:the four/135m". Same title and runtime at several venues is one
 *   film; a different runtime is evidence of a different film (e.g. a 53-
 *   and a 60-minute programme with the same title), so it stays separate.
 *   Without a runtime there's no evidence either way: the key is the title.
 * - `programme:<source>/<venue id>/<showing id>`: a double bill or similar,
 *   scoped to the venue's own event, so different programmes are never
 *   merged (not by title, and not by the films they contain).
 */

export type FilmKind = "film" | "programme";

export function tmdbKey(tmdbId: number): string {
  return `tmdb:${tmdbId}`;
}

/**
 * Normalised title for matching unmatched films across venues: case,
 * accents, punctuation and spacing don't matter, "&" equals "and".
 * "Secret Screening!" and "secret  screening" both give "secret screening".
 */
export function normaliseTitle(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function titleKey(title: string, runtimeMinutes: number | null): string {
  // A title of only punctuation ("???") still needs a non-empty key.
  const name = normaliseTitle(title) || title.trim().toLowerCase();
  return runtimeMinutes === null
    ? `title:${name}`
    : `title:${name}/${runtimeMinutes}m`;
}

export function programmeKey(
  source: string,
  venueSourceId: string,
  showingId: string,
): string {
  return `programme:${source}/${venueSourceId}/${showingId}`;
}
