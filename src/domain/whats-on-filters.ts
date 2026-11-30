/**
 * The "What's on" page's filters, as they appear in the URL:
 *
 *   /?date=2026-12-01&q=dune&cinema=vue-islington&area=islington&format=imax&time=evening
 *
 * URL parameters are untrusted input (typed, shared, stale or probed), so each
 * one is validated independently, and invalid values are dropped and fall back
 * to the default rather than causing an error. A stale link still shows
 * something useful.
 */
import { z } from "zod";
import { type AreaId, isAreaId } from "./areas";
import { addDays } from "./london-time";
import { isTimeOfDay, type TimeOfDay } from "./time-of-day";

/** How many days the date selector offers: today plus the next 13. */
export const DATE_RANGE_DAYS = 14;

export type WhatsOnFilters = {
  /** London date, "YYYY-MM-DD". Always set (defaults to today). */
  date: string;
  /** Film title search text. */
  q?: string;
  /** Venue slug. */
  cinema?: string;
  area?: AreaId;
  /** Format id, e.g. "imax". */
  format?: string;
  time?: TimeOfDay;
};

/** What Next.js passes to a page as `searchParams` (after awaiting it). */
export type RawSearchParams = Record<string, string | string[] | undefined>;

const SLUG = z
  .string()
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const SEARCH_MAX_LENGTH = 100;

/** `?a=1&a=2` arrives as an array, so take the first value. */
function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** A real calendar date (rejects 2026-02-30) within the selectable range. */
function parseDate(value: string | undefined, today: string): string {
  if (!ISO_DATE.safeParse(value).success) return today;
  const date = value as string;
  // addDays(date, 0) normalises impossible dates (2026-02-30 → 2026-03-02).
  if (addDays(date, 0) !== date) return today;
  const last = addDays(today, DATE_RANGE_DAYS - 1);
  return date >= today && date <= last ? date : today;
}

function parseSearch(value: string | undefined): string | undefined {
  const text = value?.replace(/\s+/g, " ").trim().slice(0, SEARCH_MAX_LENGTH);
  return text ? text : undefined;
}

function parseSlug(value: string | undefined): string | undefined {
  const result = SLUG.safeParse(value);
  return result.success ? result.data : undefined;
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
  if (area && isAreaId(area)) filters.area = area;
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
