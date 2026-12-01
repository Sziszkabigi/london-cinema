/**
 * Film identity keys (ADR 0003, decision 6), stored in `films.identity_key`.
 * Every key is computed from one showing's own data, never from other
 * venues, so identities don't depend on which venues a run includes or the
 * order they arrive in. The strongest available evidence decides:
 *
 * 1. `tmdb:<id>`: a single film matched to TMDB.
 * 2. `package:<sorted ids>`: a shorts package with at least 2 matched
 *    component films (e.g. "package:431591+644120"). Same shorts, same
 *    content, whatever each venue calls it or however it rounds the runtime.
 *    With fewer than 2 ids the evidence is too thin (an incomplete list
 *    could match a different package), so rules 4–5 apply instead.
 * 3. `programme:<source>/<venue>/<showing id>`: a double bill or similar,
 *    scoped to the venue's own event. Never merged across venues: the same
 *    component films don't make the same programme (e.g. LOTR extended vs
 *    theatrical editions).
 * 4. `event:<source>/<venue>/<showing id>`: an unmatched film with a
 *    generic title ("Secret Screening", "Mystery Movie"). Different films
 *    hide behind such titles, so they never merge, not even within a venue.
 * 5. `title:<normalised title>`: any other unmatched film. Runtime is not
 *    part of the key: cinemas report the same film's runtime differently
 *    (only 58% agree exactly; ADR 0003), so it's a warning signal instead.
 */

export type FilmKind = "film" | "programme";

export function tmdbKey(tmdbId: number): string {
  return `tmdb:${tmdbId}`;
}

/** Shorts packages need at least this many matched component films. */
export const MIN_PACKAGE_IDS = 2;

/** `package:<ids>`, or null when there aren't enough ids to be evidence. */
export function packageKey(componentTmdbIds: readonly number[]): string | null {
  const ids = [...new Set(componentTmdbIds)].sort((a, b) => a - b);
  return ids.length >= MIN_PACKAGE_IDS ? `package:${ids.join("+")}` : null;
}

export function programmeKey(
  source: string,
  venueSourceId: string,
  showingId: string,
): string {
  return `programme:${source}/${venueSourceId}/${showingId}`;
}

export function eventKey(
  source: string,
  venueSourceId: string,
  showingId: string,
): string {
  return `event:${source}/${venueSourceId}/${showingId}`;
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

export function titleKey(title: string): string {
  // A title of only punctuation ("???") still needs a non-empty key.
  return `title:${normaliseTitle(title) || title.trim().toLowerCase()}`;
}

/**
 * Words that mark a title as a placeholder for an unannounced film. Matching
 * is deliberately broad: a false positive (a real film called "Mystery
 * Road") only costs a separate page per event, never a wrong merge.
 */
const GENERIC_TITLE = new RegExp(
  [
    "\\b(secret|mystery|surprise|unannounced|unnamed)\\b",
    "\\bsneak (preview|peek)\\b",
    "\\b(film|movie|title) (tba|tbc|to be (announced|confirmed))\\b",
    "^(tba|tbc|to be (announced|confirmed))$",
    "\\bmembers?( only)? (screening|preview|film|movie)\\b",
  ].join("|"),
);

export function isGenericTitle(title: string): boolean {
  return GENERIC_TITLE.test(normaliseTitle(title));
}
