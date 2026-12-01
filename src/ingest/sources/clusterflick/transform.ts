/**
 * Clusterflick venue file → our screenings (ADR 0003, decisions 4, 5, 6, 9).
 * Pure: no I/O and no clock (`now` is a parameter), so it's tested against
 * saved fixtures and hand-made cases.
 *
 * Screening identity (`source_ref`) is
 *   <venue id>/<showingId>/<time ms>/<variant>
 * where the variant is the formats plus accessibility (`screeningVariant`).
 * Never part of it: the screen, booking URL, availability, notes, or the
 * order records arrive in. Copies with the same identity are merged into
 * one screening (see `mergeCopies`).
 *
 * Licence boundary: only TMDB ids leave this module, and from `overview`
 * only the runtime and certificate. (The schema has already stripped
 * everything else.)
 */
import { screeningVariant } from "@/domain/screening-variant";
import {
  eventKey,
  type FilmKind,
  isGenericTitle,
  packageKey,
  programmeKey,
  titleKey,
  tmdbKey,
} from "@/domain/film-keys";
import type {
  ClusterflickPerformance,
  ClusterflickShowing,
  VenueFile,
} from "./schema";

export const SOURCE = "clusterflick";
/** Performances further ahead than this are dropped as implausible. */
export const MAX_DAYS_AHEAD = 400;
export const NOTES_MAX_LENGTH = 200;

/** UK (BBFC) certificates we show; anything else is dropped. */
const CERTIFICATES = new Set(["U", "PG", "12", "12A", "15", "18", "R18"]);

/** Clusterflick occasion → our id (ADR 0003), in display order. */
const OCCASIONS = [
  ["intro", "intro"],
  ["qAndA", "q-and-a"],
  ["inConversation", "in-conversation"],
  ["panel", "panel"],
  ["guestAppearance", "guest-appearance"],
  ["liveScore", "live-score"],
  ["premiere", "premiere"],
  ["preview", "preview"],
] as const;

/** The film or programme a screening belongs to. */
export type FilmRef = {
  identityKey: string;
  kind: FilmKind;
  /** Only for films matched to TMDB; never for programmes. */
  tmdbId: number | null;
  /** Programmes only: the TMDB ids of the films it contains, if matched. */
  componentTmdbIds: number[] | null;
  title: string;
  runtimeMinutes: number | null;
  certificate: string | null;
};

export type IncomingScreening = {
  sourceRef: string;
  film: FilmRef;
  startsAt: Date;
  /**
   * The runtime this venue reports for this screening (e.g. 53 or 60 min for
   * the same package). Kept per screening for end times later; the film's
   * own runtime is the most common value across venues.
   */
  runtimeMinutes: number | null;
  /** Internal only: never shown, never part of identity. */
  screen: string | null;
  bookingUrl: string | null;
  soldOut: boolean;
  formats: string[];
  subtitled: boolean;
  audioDescribed: boolean;
  hardOfHearing: boolean;
  relaxed: boolean;
  babyFriendly: boolean;
  notes: string | null;
  occasions: string[];
};

export type TransformStats = {
  /** Valid performances in imported categories (before filtering). */
  performances: number;
  /** Already started, so dropped. */
  past: number;
  /** More than MAX_DAYS_AHEAD days ahead, so dropped. */
  tooFarAhead: number;
  /** Copies merged into another screening with the same identity. */
  merged: number;
  /** Booking URLs dropped because they weren't http(s). */
  unsafeBookingUrls: number;
  /** Screenings produced. */
  screenings: number;
};

export function transformVenueFile({
  venueSourceId,
  file,
  now,
}: {
  /** Clusterflick's venue id, e.g. "odeon.co.uk-greenwich". */
  venueSourceId: string;
  file: VenueFile;
  now: Date;
}): { screenings: IncomingScreening[]; stats: TransformStats } {
  const stats: TransformStats = {
    performances: 0,
    past: 0,
    tooFarAhead: 0,
    merged: 0,
    unsafeBookingUrls: 0,
    screenings: 0,
  };
  const latest = now.getTime() + MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000;
  const copies = new Map<string, IncomingScreening[]>();

  for (const showing of file.showings) {
    const film = filmRef(venueSourceId, showing);
    for (const performance of showing.performances) {
      stats.performances += 1;
      if (performance.time < now.getTime()) {
        stats.past += 1;
        continue;
      }
      if (performance.time > latest) {
        stats.tooFarAhead += 1;
        continue;
      }
      const screening = toScreening(venueSourceId, showing, performance, film);
      if (performance.bookingUrl && screening.bookingUrl === null) {
        stats.unsafeBookingUrls += 1;
      }
      const list = copies.get(screening.sourceRef) ?? [];
      list.push(screening);
      copies.set(screening.sourceRef, list);
    }
  }

  const screenings = [...copies.values()]
    .map((group) => {
      stats.merged += group.length - 1;
      return mergeCopies(group);
    })
    // Deterministic output, whatever order the source used.
    .sort((a, b) => compare(a.sourceRef, b.sourceRef));
  stats.screenings = screenings.length;
  return { screenings, stats };
}

// ---------------------------------------------------------------------------
// Films and programmes
// ---------------------------------------------------------------------------

/**
 * The strongest available evidence decides a showing's film identity
 * (src/domain/film-keys.ts). Computed from this showing alone, so it never
 * depends on other venues or on input order.
 */
function filmRef(venueSourceId: string, showing: ClusterflickShowing): FilmRef {
  const details = {
    title: cleanText(showing.title),
    runtimeMinutes: runtimeMinutes(showing.overview.duration),
    certificate: certificate(showing.overview.classification),
  };
  const componentIds = uniqueSorted(
    (showing.themoviedbs ?? []).map((t) => t.id),
  );
  const components = componentIds.length > 0 ? componentIds : null;

  // Double bills and similar: standalone programmes, keyed by the venue's
  // own event, never by one (or all) of the component films' TMDB ids.
  if (showing.category === "multiple-movies") {
    return {
      ...details,
      kind: "programme",
      identityKey: programmeKey(SOURCE, venueSourceId, showing.showingId),
      tmdbId: null,
      componentTmdbIds: components,
    };
  }

  // A single film matched to TMDB.
  if (showing.themoviedb) {
    return {
      ...details,
      kind: "film",
      identityKey: tmdbKey(showing.themoviedb.id),
      tmdbId: showing.themoviedb.id,
      componentTmdbIds: null,
    };
  }

  // A shorts package with at least 2 matched films: the films are the
  // evidence, so the same package merges across venues and chains even when
  // titles are cut short or runtimes differ.
  const pkg = showing.category === "shorts" ? packageKey(componentIds) : null;
  if (pkg) {
    return {
      ...details,
      kind: "film",
      identityKey: pkg,
      tmdbId: null,
      componentTmdbIds: components,
    };
  }

  // Unmatched. A generic title ("Secret Screening") says nothing about which
  // film it is, so it's keyed by the venue's own event and never merged.
  // Otherwise the normalised title decides.
  return {
    ...details,
    kind: "film",
    identityKey: isGenericTitle(details.title)
      ? eventKey(SOURCE, venueSourceId, showing.showingId)
      : titleKey(details.title),
    tmdbId: null,
    componentTmdbIds: components,
  };
}

function runtimeMinutes(durationMs: number | undefined): number | null {
  if (durationMs === undefined) return null;
  const minutes = Math.round(durationMs / 60_000);
  // 0 means unknown; anything over ~16 hours is a data error.
  return minutes > 0 && minutes <= 1000 ? minutes : null;
}

function certificate(classification: string | undefined): string | null {
  const value = classification?.trim().toUpperCase();
  return value && CERTIFICATES.has(value) ? value : null;
}

// ---------------------------------------------------------------------------
// Screenings
// ---------------------------------------------------------------------------

function toScreening(
  venueSourceId: string,
  showing: ClusterflickShowing,
  performance: ClusterflickPerformance,
  film: FilmRef,
): IncomingScreening {
  const access = performance.accessibility;
  const flags = {
    subtitled: access.subtitled === true,
    audioDescribed: access.audioDescription === true,
    hardOfHearing: access.hardOfHearing === true,
    relaxed: access.relaxed === true,
    babyFriendly: access.babyFriendly === true,
    // dogFriendly: no column, ignored (ADR 0003).
  };
  const formats = formatsOf(performance.format);
  const variant = screeningVariant({ ...flags, formats });

  return {
    sourceRef: `${venueSourceId}/${showing.showingId}/${performance.time}/${variant}`,
    film,
    startsAt: new Date(performance.time),
    runtimeMinutes: film.runtimeMinutes,
    screen: performance.screen ? cleanText(performance.screen) : null,
    bookingUrl: safeUrl(performance.bookingUrl),
    soldOut: performance.status.soldOut === true,
    formats,
    ...flags,
    notes: cleanNotes(performance.notes),
    occasions: OCCASIONS.filter(([key]) => performance.occasions[key]).map(
      ([, id]) => id,
    ),
  };
}

/** Our format ids: source (35mm...), presentation (imax...), and "3d". */
function formatsOf(format: ClusterflickPerformance["format"]): string[] {
  const values = [format.source, format.presentation]
    .filter((v): v is string => Boolean(v))
    .map(formatId)
    .filter(Boolean);
  if (format.dimension && formatId(format.dimension) === "3d") {
    values.push("3d"); // 2D is the norm and isn't stored
  }
  return uniqueSorted(values);
}

/** Lowercase, and only [a-z0-9-], since formats appear in URLs (?format=). */
function formatId(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** http(s) URLs only: these become clickable links (ADR 0003, decision 9). */
function safeUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.href
      : null;
  } catch {
    return null; // not an absolute URL
  }
}

// Control characters (C0 and C1) and zero-width/bidi formatting characters.
const INVISIBLE = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤﻿]/g;

function cleanText(value: string): string {
  return value.replace(INVISIBLE, "").replace(/\s+/g, " ").trim();
}

/** Lines joined with " · ", duplicates removed, capped at 200 characters. */
function cleanNotes(notes: string): string | null {
  const lines = [
    ...new Set(notes.split(/\r?\n/).map(cleanText).filter(Boolean)),
  ];
  if (lines.length === 0) return null;
  const text = lines.join(" · ");
  return text.length <= NOTES_MAX_LENGTH
    ? text
    : text.slice(0, NOTES_MAX_LENGTH - 1).trimEnd() + "…";
}

// ---------------------------------------------------------------------------
// Merging copies with the same identity
// ---------------------------------------------------------------------------

/**
 * Copies of one screening (same showing, time and variant) that differ only
 * in screen, booking URL, notes or availability become one screening:
 * - sold out only if every copy is (otherwise there's a way to book);
 * - the booking URL, notes, screen and occasions come from one
 *   representative copy, chosen deterministically, preferring available
 *   copies with a booking link (see `representativeOrder`).
 */
export function mergeCopies(copies: IncomingScreening[]): IncomingScreening {
  const [representative] = [...copies].sort(representativeOrder);
  return {
    ...representative,
    soldOut: copies.every((c) => c.soldOut),
  };
}

/**
 * 1. available with a booking link; 2. available without one; 3. sold out
 * with a link; 4. sold out without. Then by booking URL, notes, screen and
 * film, so the choice never depends on input order.
 */
function representativeOrder(a: IncomingScreening, b: IncomingScreening) {
  const rank = (s: IncomingScreening) =>
    (s.soldOut ? 2 : 0) + (s.bookingUrl === null ? 1 : 0);
  return (
    rank(a) - rank(b) ||
    compare(a.bookingUrl ?? "", b.bookingUrl ?? "") ||
    compare(a.notes ?? "", b.notes ?? "") ||
    compare(a.screen ?? "", b.screen ?? "") ||
    compare(a.film.identityKey, b.film.identityKey) ||
    compare(a.occasions.join(), b.occasions.join())
  );
}

// ---------------------------------------------------------------------------

/** Plain code-point comparison: stable across machines and locales. */
function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function uniqueSorted<T extends string | number>(values: T[]): T[] {
  return [...new Set(values)].sort((a, b) =>
    typeof a === "number" && typeof b === "number"
      ? a - b
      : compare(String(a), String(b)),
  );
}
