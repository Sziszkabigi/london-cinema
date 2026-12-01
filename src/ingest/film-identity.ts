/**
 * Film identity across a run (ADR 0003, decision 6). Pure: the loader
 * (Step 4d) reads the current films, calls `planFilms`, and applies the plan.
 *
 * - Every film or programme has one `identity_key` (see src/domain/film-keys.ts).
 * - Slugs are assigned once and never changed, so URLs stay stable.
 * - **Continuity (adoption):** an unmatched film's identity can change: it
 *   gains a TMDB match, a package gains another matched film, or a venue
 *   corrects its title. When the
 *   old identity has disappeared and its screenings (same `source_ref`s)
 *   arrive under a new one, the existing row is re-keyed and keeps its slug,
 *   so its URL survives. Evidence is the shared screenings, never the title,
 *   so unrelated films are never merged.
 * - Programmes and TMDB-matched films are never re-keyed or adopted.
 * - Display details (title, runtime, certificate) are the most common value
 *   across all incoming showings, so one venue's typo doesn't win.
 */
import { type FilmKind, normaliseTitle } from "@/domain/film-keys";
import { slugify } from "@/domain/slug";
import type { FilmRef } from "./sources/clusterflick/transform";

/** Every incoming reference to one film, across all venues in the run. */
export type FilmCandidate = {
  identityKey: string;
  kind: FilmKind;
  tmdbId: number | null;
  componentTmdbIds: number[] | null;
  /** One entry per screening, so frequent values are counted correctly. */
  titles: string[];
  runtimes: (number | null)[];
  certificates: (string | null)[];
  sourceRefs: string[];
};

export type ExistingFilm = {
  id: number;
  identityKey: string;
  kind: FilmKind;
  slug: string;
};

export type FilmDetails = {
  title: string;
  runtimeMinutes: number | null;
  certificate: string | null;
};

export type FilmPlan = {
  /** New rows. */
  create: (FilmDetails & {
    identityKey: string;
    kind: FilmKind;
    tmdbId: number | null;
    componentTmdbIds: number[] | null;
    slug: string;
  })[];
  /** Existing rows whose details are refreshed. Never a slug change. */
  update: (FilmDetails & {
    id: number;
    componentTmdbIds: number[] | null;
  })[];
  /**
   * Existing unmatched rows re-keyed to a new identity (a TMDB match, or a
   * corrected title or runtime). Never a slug change, so URLs survive.
   */
  adopt: (FilmDetails & {
    id: number;
    identityKey: string;
    tmdbId: number | null;
  })[];
};

/** Groups screenings' film references into one candidate per identity. */
export function collectFilmCandidates(
  screenings: readonly { sourceRef: string; film: FilmRef }[],
): FilmCandidate[] {
  const byKey = new Map<string, FilmCandidate>();
  for (const { sourceRef, film } of screenings) {
    let candidate = byKey.get(film.identityKey);
    if (!candidate) {
      candidate = {
        identityKey: film.identityKey,
        kind: film.kind,
        tmdbId: film.tmdbId,
        componentTmdbIds: film.componentTmdbIds,
        titles: [],
        runtimes: [],
        certificates: [],
        sourceRefs: [],
      };
      byKey.set(film.identityKey, candidate);
    }
    candidate.titles.push(film.title);
    candidate.runtimes.push(film.runtimeMinutes);
    candidate.certificates.push(film.certificate);
    candidate.sourceRefs.push(sourceRef);
  }
  return [...byKey.values()];
}

/** The venue part of a `source_ref` (`<venue id>/<showingId>/...`). */
const venueOf = (sourceRef: string) => sourceRef.split("/", 1)[0];

export function planFilms({
  candidates,
  existing,
  filmIdBySourceRef,
  processedVenues,
}: {
  candidates: readonly FilmCandidate[];
  existing: readonly ExistingFilm[];
  /** Which film each stored future screening (by source_ref) belongs to. */
  filmIdBySourceRef: ReadonlyMap<string, number>;
  /**
   * Source venue ids processed in this run. A film that still has stored
   * screenings at other venues hasn't disappeared, so it's never re-keyed.
   */
  processedVenues: ReadonlySet<string>;
}): FilmPlan {
  const plan: FilmPlan = { create: [], update: [], adopt: [] };
  const byKey = new Map(existing.map((f) => [f.identityKey, f]));
  const takenSlugs = new Set(existing.map((f) => f.slug));
  const sorted = ordered(candidates);
  const adoptions = assignAdoptions({
    candidates: sorted,
    existing,
    byKey,
    filmIdBySourceRef,
    processedVenues,
  });

  for (const candidate of sorted) {
    const details = chooseDetails(candidate);
    const known = byKey.get(candidate.identityKey);
    if (known) {
      plan.update.push({
        id: known.id,
        ...details,
        componentTmdbIds: candidate.componentTmdbIds,
      });
      continue;
    }

    const targetId = adoptions.get(candidate.identityKey);
    if (targetId !== undefined) {
      plan.adopt.push({
        id: targetId,
        identityKey: candidate.identityKey,
        tmdbId: candidate.tmdbId,
        ...details,
      });
      continue;
    }

    const slug = uniqueSlug(slugBase(candidate, details.title), takenSlugs);
    takenSlugs.add(slug);
    plan.create.push({
      identityKey: candidate.identityKey,
      kind: candidate.kind,
      tmdbId: candidate.tmdbId,
      componentTmdbIds: candidate.componentTmdbIds,
      slug,
      ...details,
    });
  }
  return plan;
}

/** A fixed order, so the same input always gives the same plan and slugs. */
function ordered(candidates: readonly FilmCandidate[]): FilmCandidate[] {
  return [...candidates].sort((a, b) => compare(a.identityKey, b.identityKey));
}

/**
 * Which new film identities continue which existing unmatched rows.
 *
 * An existing film F can be adopted by a new candidate C only if:
 * - F is an unmatched film (not TMDB-matched, not a programme), and C is a
 *   film (not a programme) whose identity doesn't exist yet;
 * - F's own identity has disappeared: it isn't among this run's candidates,
 *   and F has no stored screenings at venues this run didn't process;
 * - C's screenings are currently stored against F (shared `source_ref`s).
 *
 * Strongest evidence first (most shared screenings; ties: lower film id,
 * then identity key). Each film and each candidate is used at most once.
 */
function assignAdoptions({
  candidates,
  existing,
  byKey,
  filmIdBySourceRef,
  processedVenues,
}: {
  candidates: readonly FilmCandidate[];
  existing: readonly ExistingFilm[];
  byKey: ReadonlyMap<string, ExistingFilm>;
  filmIdBySourceRef: ReadonlyMap<string, number>;
  processedVenues: ReadonlySet<string>;
}): Map<string, number> {
  const candidateKeys = new Set(candidates.map((c) => c.identityKey));
  const elsewhere = new Set<number>(); // films still shown at unprocessed venues
  for (const [ref, filmId] of filmIdBySourceRef) {
    if (!processedVenues.has(venueOf(ref))) elsewhere.add(filmId);
  }
  const eligible = new Set(
    existing
      .filter(
        (f) =>
          f.kind === "film" &&
          !f.identityKey.startsWith("tmdb:") &&
          !candidateKeys.has(f.identityKey) &&
          !elsewhere.has(f.id),
      )
      .map((f) => f.id),
  );

  const links: { key: string; filmId: number; count: number }[] = [];
  for (const candidate of candidates) {
    if (candidate.kind !== "film" || byKey.has(candidate.identityKey)) continue;
    const counts = new Map<number, number>();
    for (const ref of candidate.sourceRefs) {
      const id = filmIdBySourceRef.get(ref);
      if (id !== undefined && eligible.has(id)) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    for (const [filmId, count] of counts) {
      links.push({ key: candidate.identityKey, filmId, count });
    }
  }
  links.sort(
    (a, b) => b.count - a.count || a.filmId - b.filmId || compare(a.key, b.key),
  );

  const assigned = new Map<string, number>();
  const usedFilms = new Set<number>();
  for (const { key, filmId } of links) {
    if (assigned.has(key) || usedFilms.has(filmId)) continue;
    assigned.set(key, filmId);
    usedFilms.add(filmId);
  }
  return assigned;
}

/** Runtimes further apart than this under one identity are worth a look. */
export const RUNTIME_CONFLICT_MINUTES = 20;

/**
 * Review signals, never automatic splits (ADR 0003, decision 6): identities
 * matched by title or by a package's films whose evidence disagrees. They're
 * reported in the run's warnings so a person can decide (manual overrides,
 * ADR 0002). Sorted, so the output is deterministic.
 */
export function identityWarnings(
  candidates: readonly FilmCandidate[],
): string[] {
  const warnings: string[] = [];
  for (const c of ordered(candidates)) {
    if (
      !c.identityKey.startsWith("title:") &&
      !c.identityKey.startsWith("package:")
    ) {
      continue;
    }
    const runtimes = c.runtimes.filter((r): r is number => r !== null);
    if (runtimes.length > 1) {
      const min = Math.min(...runtimes);
      const max = Math.max(...runtimes);
      if (max - min > RUNTIME_CONFLICT_MINUTES) {
        warnings.push(
          `${c.identityKey}: runtimes differ (${min}–${max} min); check it's one film`,
        );
      }
    }
    const certificates = [
      ...new Set(c.certificates.filter((x): x is string => x !== null)),
    ].sort();
    if (certificates.length > 1) {
      warnings.push(
        `${c.identityKey}: certificates differ (${certificates.join(", ")}); check it's one film`,
      );
    }
    if (c.identityKey.startsWith("package:")) {
      const firstWords = new Set(
        c.titles.map((t) => normaliseTitle(t).split(" ")[0] ?? ""),
      );
      if (firstWords.size > 1) {
        warnings.push(
          `${c.identityKey}: titles look unrelated (${[...firstWords].sort().join(", ")}…); check it's one package`,
        );
      }
    }
  }
  return warnings;
}

/** Most common value; ties go to the shortest, then alphabetical. */
function mostCommon<T extends string | number>(values: (T | null)[]): T | null {
  const counts = new Map<T, number>();
  for (const v of values)
    if (v !== null) counts.set(v, (counts.get(v) ?? 0) + 1);
  const [best] = [...counts].sort(
    (a, b) =>
      b[1] - a[1] ||
      String(a[0]).length - String(b[0]).length ||
      compare(String(a[0]), String(b[0])),
  );
  return best ? best[0] : null;
}

/** "…Tiger Who Came to..." : a venue cut the title short. */
const looksTruncated = (title: string) => /(\.\.\.|…)\s*$/.test(title);

function chooseDetails(candidate: FilmCandidate): FilmDetails {
  // Truncated titles only count if no venue gives a complete one.
  const complete = candidate.titles.filter((t) => !looksTruncated(t));
  return {
    title:
      mostCommon(complete.length > 0 ? complete : candidate.titles) ??
      candidate.identityKey,
    runtimeMinutes: mostCommon(candidate.runtimes),
    certificate: mostCommon(candidate.certificates),
  };
}

function slugBase(candidate: FilmCandidate, title: string): string {
  const base =
    slugify(title) || (candidate.kind === "programme" ? "programme" : "film");
  return candidate.tmdbId !== null ? `${base}-${candidate.tmdbId}` : base;
}

/** `base`, or `base-2`, `base-3`... if taken. */
export function uniqueSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const slug = `${base}-${n}`;
    if (!taken.has(slug)) return slug;
  }
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
