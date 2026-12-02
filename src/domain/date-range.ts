/**
 * The browsing window (Stage 6 of docs/plans/ui-performance.md, product
 * decision of 2026-12-02): **today and the following six days**, in London
 * time. The app helps people find a film for today, tomorrow or the
 * weekend, so every page with dates (What's on, film and cinema pages)
 * offers these seven days, and nothing beyond them.
 *
 * - Dates outside it fall back to today (`parseDate`, then the canonical
 *   redirect).
 * - Screenings further ahead are still stored (ingestion and retention are
 *   unchanged); they become browsable as the window moves on.
 * - Dates are London calendar dates ("YYYY-MM-DD"), so a day is a day across
 *   clock changes.
 *
 * Extensible: everything takes a `DateRange`, not the number 7, so a
 * calendar for later dates can be added by widening the range (see the
 * plan's Stage 6 notes).
 */
import { addDays, londonLocalToUtc } from "./london-time";

/** Today plus the next six days. */
export const BROWSING_DAYS = 7;

/** The first and last selectable London dates, inclusive. */
export type DateRange = { first: string; last: string };

/** The browsing window from `today`: today to today + 6. */
export function browsingWindow(today: string): DateRange {
  return { first: today, last: addDays(today, BROWSING_DAYS - 1) };
}

export function isInRange(date: string, range: DateRange): boolean {
  return date >= range.first && date <= range.last;
}

/** Every date of the range, in order. */
export function datesIn(range: DateRange): string[] {
  const dates: string[] = [];
  for (let date = range.first; date <= range.last; date = addDays(date, 1)) {
    dates.push(date);
  }
  return dates;
}

/**
 * The instant the range ends: midnight (London) after its last day. Queries
 * show screenings before it, so a 23:30 screening on the last day counts
 * and 00:30 the day after doesn't, in GMT and BST alike.
 */
export function rangeEnd(range: DateRange): Date {
  return londonLocalToUtc(addDays(range.last, 1), "00:00");
}
