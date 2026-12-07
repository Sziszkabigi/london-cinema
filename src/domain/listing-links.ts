/**
 * Every link that carries listing selections (Stage 5 of
 * docs/plans/ui-performance.md): date changes, search, pagination, empty
 * states, chips, and the links from What's on to film and cinema pages.
 * Pages and components build their links here, so the rules live in one
 * place and are unit-tested.
 *
 * **Which selections travel where** (only what the target page can use;
 * anything else is dropped, and only then):
 *
 * | Target       | date | q   | areas | cinemas | time | format | page |
 * | ------------ | ---- | --- | ----- | ------- | ---- | ------ | ---- |
 * | What's on    | ✓    | ✓   | ✓     | ✓       | ✓    | ✓      | ✓*   |
 * | Film page    | ✓    |     | ✓     | ✓       | ✓    | ✓      | ✓*   |
 * | Cinema page  | ✓    |     |       |         | ✓    | ✓      |      |
 *
 * \* Only pagination links keep the page; every other change starts again
 * at page 1 (page 3 of one result set isn't page 3 of another).
 *
 * All URLs are canonical (`listingFiltersHref`): one URL per selection.
 *
 * The Films list (`/films`, Stage 9) has its own two selections, a title
 * search and a page (`filmsListHref`); nothing travels to or from it.
 */
import { formatLabel } from "./formats";
import {
  cinemasWithinAreas,
  clearAllFilters,
  type ListingFilters,
  listingFiltersHref,
  parsePage,
} from "./listing-filters";
import { type RegionId, regionLabel } from "./regions";
import { TIME_OF_DAY_LABELS } from "./time-of-day";
import { trackingParams, withTrackingParams } from "./tracking-params";
import { first, parseSearch, type RawSearchParams } from "./whats-on-filters";

/** Filters without the page (and its value), for "start again at page 1". */
function firstPage(filters: ListingFilters): ListingFilters {
  const next = { ...filters };
  delete next.page;
  return next;
}

// ---------------------------------------------------------------------------
// What's on
// ---------------------------------------------------------------------------

/** What's on with these selections, page 1. */
export function whatsOnHref(filters: ListingFilters, today: string): string {
  return listingFiltersHref(firstPage(filters), today);
}

/** What's on for another date, keeping every selection (page 1). */
export function dateHref(
  filters: ListingFilters,
  date: string,
  today: string,
): string {
  return whatsOnHref({ ...filters, date }, today);
}

/** The filters after a search: the new text (or none), everything else kept. */
export function withSearch(
  filters: ListingFilters,
  q: string | undefined,
): ListingFilters {
  const next = firstPage(filters);
  delete next.q;
  return q ? { ...next, q } : next;
}

/**
 * A results page, keeping every selection. Page 1 has no parameter. `path`
 * is What's on ("/") or a film's page (with its selections, `filmPageFilters`).
 */
export function pageHref(
  filters: ListingFilters,
  page: number,
  today: string,
  path = "/",
): string {
  return listingFiltersHref(
    { ...filters, page: page >= 2 ? page : undefined },
    today,
    path,
  );
}

// ---------------------------------------------------------------------------
// Film and cinema pages
// ---------------------------------------------------------------------------

/** The selections a film page uses: date, areas, cinemas, time, format. */
export function filmPageFilters(filters: ListingFilters): ListingFilters {
  const next: ListingFilters = {
    date: filters.date,
    areas: filters.areas,
    cinemas: filters.cinemas,
  };
  if (filters.time) next.time = filters.time;
  if (filters.format) next.format = filters.format;
  return next;
}

/** The selections a cinema page uses: date, time, format (the cinema is fixed). */
export function cinemaPageFilters(filters: ListingFilters): ListingFilters {
  const next: ListingFilters = { date: filters.date, areas: [], cinemas: [] };
  if (filters.time) next.time = filters.time;
  if (filters.format) next.format = filters.format;
  return next;
}

/**
 * A film's page with the compatible selections, for the same date (it
 * shows one date at a time, Stage 8). Never a page number: page 2 of
 * What's on isn't page 2 of a film's cinemas.
 */
export function filmHref(
  slug: string,
  filters: ListingFilters,
  today: string,
): string {
  return listingFiltersHref(filmPageFilters(filters), today, `/films/${slug}`);
}

/** A cinema's page with the compatible selections. */
export function cinemaPageHref(
  slug: string,
  filters: ListingFilters,
  today: string,
): string {
  return listingFiltersHref(
    cinemaPageFilters(filters),
    today,
    `/cinemas/${slug}`,
  );
}

/**
 * The read-only route that returns a What's on card's hidden cinemas
 * ("Show all cinemas"): the film, plus the page's date and filters exactly
 * as in its canonical URL (no page: the cinemas don't depend on it).
 */
export function hiddenCinemasHref(
  filmSlug: string,
  filters: ListingFilters,
  today: string,
): string {
  const query = listingFiltersHref(firstPage(filters), today).split("?")[1];
  const film = new URLSearchParams({ film: filmSlug }).toString();
  return `/api/whats-on/cinemas?${film}${query ? `&${query}` : ""}`;
}

// ---------------------------------------------------------------------------
// Chips: active selections, each a link that removes it
// ---------------------------------------------------------------------------

export type FilterChip = { key: string; label: string; href: string };

export type ChipKind = "areas" | "cinemas" | "time" | "format";

/**
 * One chip per active selection of the given kinds, in the filter order
 * (areas, cinemas, time, format). Each links to the same page without it:
 * removing an area also removes the cinemas only it allowed. `path` is the
 * page ("/", "/films/dune", ...).
 */
export function filterChips(
  filters: ListingFilters,
  {
    path,
    today,
    kinds,
    cinemaName = new Map(),
    regionOf = new Map(),
  }: {
    path: string;
    today: string;
    kinds: readonly ChipKind[];
    cinemaName?: ReadonlyMap<string, string>;
    regionOf?: ReadonlyMap<string, RegionId | null>;
  },
): FilterChip[] {
  const base = firstPage(filters);
  const href = (next: ListingFilters) => listingFiltersHref(next, today, path);
  const chips: FilterChip[] = [];
  if (kinds.includes("areas")) {
    for (const area of filters.areas) {
      const areas = filters.areas.filter((a) => a !== area);
      chips.push({
        key: `area:${area}`,
        label: regionLabel(area),
        href: href({
          ...base,
          areas,
          cinemas: cinemasWithinAreas(filters.cinemas, areas, regionOf),
        }),
      });
    }
  }
  if (kinds.includes("cinemas")) {
    for (const cinema of filters.cinemas) {
      chips.push({
        key: `cinema:${cinema}`,
        label: cinemaName.get(cinema) ?? cinema,
        href: href({
          ...base,
          cinemas: filters.cinemas.filter((c) => c !== cinema),
        }),
      });
    }
  }
  if (kinds.includes("time") && filters.time) {
    chips.push({
      key: `time:${filters.time}`,
      label: TIME_OF_DAY_LABELS[filters.time],
      href: href({ ...base, time: undefined }),
    });
  }
  if (kinds.includes("format") && filters.format) {
    chips.push({
      key: `format:${filters.format}`,
      label: formatLabel(filters.format),
      href: href({ ...base, format: undefined }),
    });
  }
  return chips;
}

/** The same page without any filter or search, keeping the date. */
export function clearFiltersHref(
  filters: ListingFilters,
  today: string,
  path = "/",
): string {
  return listingFiltersHref(clearAllFilters(filters), today, path);
}

// ---------------------------------------------------------------------------
// What's on's empty state
// ---------------------------------------------------------------------------

export type EmptyStateAction = {
  kind:
    "next-screenings" | "any-time" | "all-formats" | "clear-search" | "clear";
  href: string;
};

/**
 * Ways out of an empty, filtered What's on day, most specific first. Each
 * keeps every other selection:
 * - the next date with matching screenings (`nextDate`, from the database;
 *   never an automatic jump, always a link), if there is one in range;
 * - without the time of day, the format or the search (when set);
 * - without any filter (keeping the date).
 */
export function emptyStateActions(
  filters: ListingFilters,
  { today, lastDate }: { today: string; lastDate: string },
  nextDate: string | null,
): EmptyStateAction[] {
  const base = firstPage(filters);
  const actions: EmptyStateAction[] = [];
  if (nextDate && nextDate > filters.date && nextDate <= lastDate) {
    actions.push({
      kind: "next-screenings",
      href: dateHref(base, nextDate, today),
    });
  }
  if (filters.time) {
    actions.push({
      kind: "any-time",
      href: whatsOnHref({ ...base, time: undefined }, today),
    });
  }
  if (filters.format) {
    actions.push({
      kind: "all-formats",
      href: whatsOnHref({ ...base, format: undefined }, today),
    });
  }
  if (filters.q) {
    actions.push({
      kind: "clear-search",
      href: whatsOnHref(withSearch(base, undefined), today),
    });
  }
  actions.push({ kind: "clear", href: clearFiltersHref(filters, today) });
  return actions;
}

// ---------------------------------------------------------------------------
// Films list (Stage 9)
// ---------------------------------------------------------------------------

/** The Films list's selections: a title search and a page (2 or more). */
export type FilmsListSelection = { q?: string; page?: number };

/**
 * Untrusted URL parameters → the Films list's selections. Invalid values
 * are dropped: an empty search is no search, and "1", "0", "abc" or "2.5"
 * is page 1. Anything else in the URL isn't used.
 */
export function parseFilmsList(raw: RawSearchParams): FilmsListSelection {
  const selection: FilmsListSelection = {};
  const q = parseSearch(first(raw.q));
  const page = parsePage(first(raw.page));
  if (q) selection.q = q;
  if (page) selection.page = page;
  return selection;
}

/**
 * The Films list's canonical URL: `/films`, then `q`, then `page` (never
 * page 1). Page links keep the search; a new search or "Clear search"
 * starts at page 1 (pass no page).
 */
export function filmsListHref({ q, page }: FilmsListSelection): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page && page >= 2) params.set("page", String(page));
  const query = params.toString();
  return query ? `/films?${query}` : "/films";
}

// ---------------------------------------------------------------------------
// Canonical redirects
// ---------------------------------------------------------------------------

/** The requested URL, rebuilt from its parameters (in the order received). */
export function requestedHref(path: string, raw: RawSearchParams): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(raw)) {
    for (const v of Array.isArray(value) ? value : [value]) {
      if (v !== undefined) params.append(name, v);
    }
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

/**
 * Where a request should be redirected, or null if it's already canonical.
 * The target is the page's canonical URL plus the request's standard UTM
 * parameters (src/domain/tracking-params.ts). Loop-free: the target is
 * canonical and parses back to the same selections.
 */
export function canonicalRedirect(
  path: string,
  raw: RawSearchParams,
  canonical: string,
): string | null {
  const target = withTrackingParams(canonical, trackingParams(raw));
  return requestedHref(path, raw) === target ? null : target;
}
