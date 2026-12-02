/**
 * The multi-select filter model for listings (docs/plans/ui-performance.md,
 * Stage 2). Pure and framework-free; it also runs in the browser (the filter
 * UI builds URLs with it), so it uses plain checks rather than Zod.
 *
 * Used by What's on and cinema pages and their queries since Stage 3, and
 * by the multi-select filter controls since Stage 4.
 *
 * URLs (canonical form, parameters in this order):
 *
 *   /?date=2026-12-05&q=dune&area=north&area=north-west
 *     &cinema=odeon-swiss-cottage&cinema=vue-harrow&format=imax&time=evening&page=2
 *
 * - **Areas and cinemas are multi-select**, as repeated parameters. No
 *   selection means "all"; that's the default and is never restricted.
 * - **Old single-selection URLs keep working** (`?area=north`,
 *   `?cinema=vue-islington`): one value is just a list of one.
 * - **Untrusted input:** invalid values are dropped, never thrown;
 *   duplicates are removed; at most 20 cinemas are kept.
 * - **Canonical:**
 *   - areas follow the fixed region order (`REGION_IDS`), and all 7 areas
 *     selected means all areas, written as no parameter;
 *   - cinemas are sorted;
 *   - the date is left out when it's today, and page 1 is never written.
 *
 *   Every combination therefore has exactly one URL.
 * - **Time and Format** stay single-select, parsed exactly as before.
 */
import type { DateRange } from "./date-range";
import { isRegionId, REGION_IDS, type RegionId } from "./regions";
import { isSlug } from "./slug";
import { isTimeOfDay, type TimeOfDay } from "./time-of-day";
import {
  first,
  parseDate,
  parseSearch,
  type RawSearchParams,
} from "./whats-on-filters";

/** At most this many individually selected cinemas (areas are unrestricted). */
export const MAX_SELECTED_CINEMAS = 20;

/** Pages beyond this are treated as page 1 (a guard against silly URLs). */
const MAX_PAGE = 10_000;

export type ListingFilters = {
  /** London date, "YYYY-MM-DD". Always set (defaults to today). */
  date: string;
  /** Search text, matched against film titles and cinema names. */
  q?: string;
  /** Selected regions, canonical order. Empty = all areas. */
  areas: RegionId[];
  /** Selected venue slugs, sorted, at most 20. Empty = all cinemas. */
  cinemas: string[];
  /** Format id, e.g. "imax". */
  format?: string;
  time?: TimeOfDay;
  /** Results page, 2 or more. Undefined = page 1. */
  page?: number;
};

/** A cinema the Cinema filter can offer. */
export type CinemaOption = {
  slug: string;
  name: string;
  region: RegionId | null;
  neighbourhood: string | null;
  /** Whether it has (visible) screenings on the chosen day. */
  hasScreenings: boolean;
};

/** A region the Area filter can offer. */
export type AreaOption = {
  id: RegionId;
  label: string;
  /** Whether any cinema in it has (visible) screenings on the chosen day. */
  hasScreenings: boolean;
};

/**
 * The choices for the filter controls (see `getListingFilterOptions`):
 * - areas: every region, in canonical order;
 * - cinemas: every cinema, sorted by name (`cinemaChoices` picks those in
 *   the selected areas with screenings, plus the selected ones);
 * - formats: those with screenings that day, plus the selected one.
 */
export type ListingFilterOptions = {
  areas: AreaOption[];
  cinemas: CinemaOption[];
  formats: { id: string; label: string }[];
};

/** `?a=1&a=2` → ["1", "2"]; a single value → [value]; missing → []. */
export function all(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

/** Valid regions, without duplicates, in `REGION_IDS` order. All 7 = []. */
export function normaliseAreas(values: readonly string[]): RegionId[] {
  const chosen = new Set(values.filter(isRegionId));
  const areas = REGION_IDS.filter((id) => chosen.has(id));
  // Every area selected is the same as no area filter: one URL for it.
  return areas.length === REGION_IDS.length ? [] : areas;
}

/**
 * Valid venue slugs, without duplicates, at most 20 (the first 20 in the
 * order given, so a URL can't be stuffed with hundreds), then sorted.
 */
export function normaliseCinemas(values: readonly string[]): string[] {
  const unique = [...new Set(values.filter((v) => isSlug(v)))];
  return unique.slice(0, MAX_SELECTED_CINEMAS).sort();
}

/** "2" → 2; "1", "0", "-3", "2.5", "x", or too large → undefined (page 1). */
export function parsePage(value: string | undefined): number | undefined {
  if (value === undefined || !/^\d{1,5}$/.test(value)) return undefined;
  const page = Number(value);
  return page >= 2 && page <= MAX_PAGE ? page : undefined;
}

/**
 * Untrusted URL parameters → valid filters. The date must lie within
 * `range` (default: the seven-day browsing window).
 */
export function parseListingFilters(
  raw: RawSearchParams,
  today: string,
  range?: DateRange,
): ListingFilters {
  const filters: ListingFilters = {
    date: parseDate(first(raw.date), today, range),
    areas: normaliseAreas(all(raw.area)),
    cinemas: normaliseCinemas(all(raw.cinema)),
  };
  const q = parseSearch(first(raw.q));
  const format = first(raw.format);
  const time = first(raw.time);
  const page = parsePage(first(raw.page));
  if (q) filters.q = q;
  if (isSlug(format)) filters.format = format;
  if (time && isTimeOfDay(time)) filters.time = time;
  if (page) filters.page = page;
  return filters;
}

/** True when anything besides the date and page narrows the results. */
export function hasActiveListingFilters(filters: ListingFilters): boolean {
  return Boolean(
    filters.q ||
    filters.areas.length ||
    filters.cinemas.length ||
    filters.format ||
    filters.time,
  );
}

/** How many filter controls are set (for the mobile "Filters (n)" toggle). */
export function activeFilterCount(filters: ListingFilters): number {
  return [
    filters.areas.length > 0,
    filters.cinemas.length > 0,
    Boolean(filters.time),
    Boolean(filters.format),
  ].filter(Boolean).length;
}

/**
 * The canonical URL for a set of filters. Selections are normalised again,
 * so even hand-built filters produce the one clean URL.
 */
export function listingFiltersHref(
  filters: ListingFilters,
  today: string,
  path = "/",
): string {
  const params = new URLSearchParams();
  if (filters.date !== today) params.set("date", filters.date);
  if (filters.q) params.set("q", filters.q);
  for (const area of normaliseAreas(filters.areas)) params.append("area", area);
  for (const cinema of normaliseCinemas(filters.cinemas)) {
    params.append("cinema", cinema);
  }
  if (filters.format) params.set("format", filters.format);
  if (filters.time) params.set("time", filters.time);
  if (filters.page && filters.page >= 2)
    params.set("page", String(filters.page));
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

// ---------------------------------------------------------------------------
// Compatibility between areas and cinemas
// ---------------------------------------------------------------------------

/**
 * Drops selected cinemas that don't exist, or that lie outside the selected
 * areas (when areas are selected). Returns the dropped slugs too, so the UI
 * can say what changed.
 *
 * `venueRegions` maps every known venue slug to its region (null when a
 * venue has none). Pass all venues, not only those with screenings that day.
 */
export function reconcileSelections(
  filters: ListingFilters,
  venueRegions: ReadonlyMap<string, RegionId | null>,
): { filters: ListingFilters; droppedCinemas: string[] } {
  const areas = new Set(filters.areas);
  const kept: string[] = [];
  const dropped: string[] = [];
  for (const slug of filters.cinemas) {
    const region = venueRegions.get(slug);
    const exists = venueRegions.has(slug);
    const inAreas = areas.size === 0 || (region != null && areas.has(region));
    (exists && inAreas ? kept : dropped).push(slug);
  }
  return {
    filters: dropped.length ? { ...filters, cinemas: kept } : filters,
    droppedCinemas: dropped,
  };
}

// ---------------------------------------------------------------------------
// Changing selections (for links and the filter UI). Any change resets the
// page: page 3 of one result set isn't page 3 of another.
// ---------------------------------------------------------------------------

function withoutPage(filters: ListingFilters): ListingFilters {
  const next = { ...filters };
  delete next.page;
  return next;
}

/** Selects or deselects one area. */
export function toggleArea(
  filters: ListingFilters,
  area: RegionId,
): ListingFilters {
  const areas = filters.areas.includes(area)
    ? filters.areas.filter((a) => a !== area)
    : [...filters.areas, area];
  return { ...withoutPage(filters), areas: normaliseAreas(areas) };
}

/**
 * Selects or deselects one cinema. Selecting a 21st cinema is refused
 * (`limitReached`), leaving the selection unchanged.
 */
export function toggleCinema(
  filters: ListingFilters,
  cinema: string,
): { filters: ListingFilters; limitReached: boolean } {
  if (filters.cinemas.includes(cinema)) {
    return {
      filters: {
        ...withoutPage(filters),
        cinemas: filters.cinemas.filter((c) => c !== cinema),
      },
      limitReached: false,
    };
  }
  if (!isSlug(cinema)) return { filters, limitReached: false };
  if (filters.cinemas.length >= MAX_SELECTED_CINEMAS) {
    return { filters, limitReached: true };
  }
  return {
    filters: {
      ...withoutPage(filters),
      cinemas: normaliseCinemas([...filters.cinemas, cinema]),
    },
    limitReached: false,
  };
}

export function clearAreas(filters: ListingFilters): ListingFilters {
  return { ...withoutPage(filters), areas: [] };
}

export function clearCinemas(filters: ListingFilters): ListingFilters {
  return { ...withoutPage(filters), cinemas: [] };
}

/** Removes every filter and the search; keeps the date. */
export function clearAllFilters(filters: ListingFilters): ListingFilters {
  return { date: filters.date, areas: [], cinemas: [] };
}

// ---------------------------------------------------------------------------
// Filter UI helpers (Stage 4). Shared by the server render and the browser,
// so the cinema list for a set of areas is the same everywhere.
// ---------------------------------------------------------------------------

/**
 * The cinemas the Cinema filter offers for the given areas: those in the
 * areas (every cinema when no area is selected) that have screenings that
 * day, plus every selected cinema, so an active filter is never hidden.
 */
export function cinemaChoices(
  cinemas: readonly CinemaOption[],
  areas: readonly RegionId[],
  selected: readonly string[],
): CinemaOption[] {
  const inAreas = new Set(areas);
  const chosen = new Set(selected);
  return cinemas.filter(
    (c) =>
      chosen.has(c.slug) ||
      (c.hasScreenings &&
        (inAreas.size === 0 || (c.region !== null && inAreas.has(c.region)))),
  );
}

/**
 * Keeps only the selected cinemas that lie in the areas (all of them when no
 * area is selected). Used when areas change, so incompatible cinema
 * selections disappear at once.
 */
export function cinemasWithinAreas(
  selected: readonly string[],
  areas: readonly RegionId[],
  regionOf: ReadonlyMap<string, RegionId | null>,
): string[] {
  if (areas.length === 0) return [...selected];
  const inAreas = new Set(areas);
  return selected.filter((slug) => {
    const region = regionOf.get(slug);
    return region != null && inAreas.has(region);
  });
}

/** Lowercase, accents removed: "Ritzy" matches "ritzy", "Amélie" "amelie". */
function fold(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * Whether a cinema matches the Cinema filter's search box: every word of the
 * query appears in its name or neighbourhood ("vue north" finds "Vue North
 * Finchley"; "brixton" finds The Ritzy by its neighbourhood).
 */
export function matchesCinemaSearch(
  cinema: Pick<CinemaOption, "name" | "neighbourhood">,
  query: string,
): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = fold(`${cinema.name} ${cinema.neighbourhood ?? ""}`);
  return words.every((w) => haystack.includes(w));
}

/** What a closed multi-select shows: "All areas", "North", "North, West", "3 areas". */
export function selectionSummary(
  labels: readonly string[],
  { all, plural }: { all: string; plural: string },
): string {
  if (labels.length === 0) return all;
  if (labels.length <= 2) return labels.join(", ");
  return `${labels.length} ${plural}`;
}
