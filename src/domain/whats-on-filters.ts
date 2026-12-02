/**
 * Shared URL parameter parsing for listing pages: the selectable date range,
 * the date and the search text. The filter model itself (areas, cinemas,
 * format, time, page) is in `listing-filters.ts`.
 *
 * URL parameters are untrusted input (typed, shared, stale or probed), so
 * invalid values are dropped and fall back to the default rather than
 * causing an error. This module also runs in the browser, so it uses plain
 * regular expressions rather than Zod.
 */
import { browsingWindow, type DateRange, isInRange } from "./date-range";
import { addDays } from "./london-time";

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
 * A real calendar date (rejects 2026-02-30) within the selectable range
 * (default: the seven-day browsing window), otherwise today. Shared by every
 * page with dates.
 */
export function parseDate(
  value: string | undefined,
  today: string,
  range: DateRange = browsingWindow(today),
): string {
  if (value === undefined || !ISO_DATE.test(value)) return today;
  const date = value;
  // addDays(date, 0) normalises impossible dates (2026-02-30 → 2026-03-02).
  if (addDays(date, 0) !== date) return today;
  return isInRange(date, range) ? date : today;
}

/** Search text: whitespace collapsed, trimmed, capped; empty → undefined. */
export function parseSearch(value: string | undefined): string | undefined {
  const text = value?.replace(/\s+/g, " ").trim().slice(0, SEARCH_MAX_LENGTH);
  return text ? text : undefined;
}
