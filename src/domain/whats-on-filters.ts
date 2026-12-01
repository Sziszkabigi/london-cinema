/**
 * The "What's on" page's filters, as they appear in the URL:
 *
 *   /?date=2026-12-01&q=dune&cinema=vue-islington&area=north-west&format=imax&time=evening
 *
 * URL parameters are untrusted input (typed, shared, stale or probed), so each
 * one is validated independently, and invalid values are dropped and fall back
 * to the default rather than causing an error. A stale link still shows
 * something useful.
 *
 * This module also runs in the browser (the filter bar builds URLs with
 * `whatsOnHref`), so it uses plain regular expressions rather than Zod, which
 * keeps Zod out of the client bundle.
 */
import { isRegionId, type RegionId } from "./regions";
import { addDays } from "./london-time";
import { isSlug } from "./slug";
import { isTimeOfDay, type TimeOfDay } from "./time-of-day";

/** How many days can be selected: today plus the next 13. */
export const DATE_RANGE_DAYS = 14;

/** How many days the desktop date selector shows before the calendar button. */
export const DATE_SELECTOR_VISIBLE_DAYS = 7;

export type WhatsOnFilters = {
  /** London date, "YYYY-MM-DD". Always set (defaults to today). */
  date: string;
  /** Search text, matched against film titles and cinema names. */
  q?: string;
  /** Venue slug. */
  cinema?: string;
  area?: RegionId;
  /** Format id, e.g. "imax". */
  format?: string;
  time?: TimeOfDay;
};

/** The choices offered by the filter controls (see getWhatsOnFilterOptions). */
export type WhatsOnFilterOptions = {
  cinemas: { slug: string; name: string }[];
  areas: { id: RegionId; label: string }[];
  formats: { id: string; label: string }[];
};

/** What Next.js passes to a page as `searchParams` (after awaiting it). */
export type RawSearchParams = Record<string, string | string[] | undefined>;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const SEARCH_MAX_LENGTH = 100;

/** `?a=1&a=2` arrives as an array, so take the first value. */
export function first(
  value: string | string[] | undefined,
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * A real calendar date (rejects 2026-02-30) within the selectable range,
 * otherwise today. Shared by every page with a date selector.
 */
export function parseDate(value: string | undefined, today: string): string {
  if (value === undefined || !ISO_DATE.test(value)) return today;
  const date = value;
  // addDays(date, 0) normalises impossible dates (2026-02-30 → 2026-03-02).
  if (addDays(date, 0) !== date) return today;
  const last = addDays(today, DATE_RANGE_DAYS - 1);
  return date >= today && date <= last ? date : today;
}

/** Search text: whitespace collapsed, trimmed, capped; empty → undefined. */
export function parseSearch(value: string | undefined): string | undefined {
  const text = value?.replace(/\s+/g, " ").trim().slice(0, SEARCH_MAX_LENGTH);
  return text ? text : undefined;
}

function parseSlug(value: string | undefined): string | undefined {
  return isSlug(value) ? value : undefined;
}

/** True when anything besides the date narrows the results. */
export function hasActiveFilters(filters: WhatsOnFilters): boolean {
  return Boolean(
    filters.q ||
    filters.cinema ||
    filters.area ||
    filters.format ||
    filters.time,
  );
}

export function parseWhatsOnFilters(
  raw: RawSearchParams,
  today: string,
): WhatsOnFilters {
  const area = first(raw.area);
  const time = first(raw.time);
  const filters: WhatsOnFilters = { date: parseDate(first(raw.date), today) };

  const q = parseSearch(first(raw.q));
  const cinema = parseSlug(first(raw.cinema));
  const format = parseSlug(first(raw.format));
  if (q) filters.q = q;
  if (cinema) filters.cinema = cinema;
  if (area && isRegionId(area)) filters.area = area;
  if (format) filters.format = format;
  if (time && isTimeOfDay(time)) filters.time = time;
  return filters;
}

/**
 * Builds the URL for a set of filters, e.g. for the date selector's links
 * (which change the date but keep the other filters). Parameters appear in a
 * fixed order, and the date is left out when it's today, so every filter
 * combination has exactly one clean URL.
 */
export function whatsOnHref(filters: WhatsOnFilters, today: string): string {
  const params = new URLSearchParams();
  if (filters.date !== today) params.set("date", filters.date);
  if (filters.q) params.set("q", filters.q);
  if (filters.cinema) params.set("cinema", filters.cinema);
  if (filters.area) params.set("area", filters.area);
  if (filters.format) params.set("format", filters.format);
  if (filters.time) params.set("time", filters.time);
  const query = params.toString();
  return query ? `/?${query}` : "/";
}
