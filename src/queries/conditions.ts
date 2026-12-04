// Fails the build if this module is ever imported into a Client Component.
import "server-only";

import {
  and,
  arrayContains,
  gte,
  ilike,
  inArray,
  lt,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { ListingFilters } from "@/domain/listing-filters";
import {
  screeningWindow,
  type TimeOfDay,
  timeOfDayHours,
} from "@/domain/time-of-day";
import { films, screenings, venues } from "@/db/schema";
import { escapeLikePattern } from "./escape-like";
import { freshScreenings } from "./freshness";

/**
 * The listing filters as SQL conditions, shared by every query that applies
 * them (What's on, film pages, the next date with screenings), so they can
 * never disagree. **OR within a filter, AND between filters.**
 *
 * The query must join `films` (for the search) and `venues`. The date and
 * time of day are handled by each query: one UTC window for one day, or
 * `timeOfDayCondition` across many days.
 */
export function selectionConditions(
  filters: Pick<ListingFilters, "q" | "areas" | "cinemas" | "format">,
): SQL[] {
  const conditions: SQL[] = [];
  // Search matches the film title OR the cinema name: "dune" finds the film
  // everywhere, "prince charles" finds everything at that cinema.
  if (filters.q) {
    const pattern = `%${escapeLikePattern(filters.q)}%`;
    const matches = or(
      ilike(films.title, pattern),
      ilike(venues.name, pattern),
    );
    if (matches) conditions.push(matches);
  }
  if (filters.areas.length > 0) {
    conditions.push(inArray(venues.area, filters.areas));
  }
  if (filters.cinemas.length > 0) {
    conditions.push(inArray(venues.slug, filters.cinemas));
  }
  // formats @> '{imax}': the screening's formats array contains this format.
  if (filters.format) {
    conditions.push(arrayContains(screenings.formats, [filters.format]));
  }
  return conditions;
}

/**
 * A time of day on any day, by the London hour of the start time (so BST
 * and GMT are both right). For queries across many days; a single day uses
 * one UTC window instead (`screeningWindow`), which the index answers better.
 */
export function timeOfDayCondition(time: TimeOfDay | undefined): SQL[] {
  if (!time) return [];
  const { from, to } = timeOfDayHours(time);
  const hour = sql`extract(hour from ${screenings.startsAt} at time zone 'Europe/London')`;
  return to === null
    ? [sql`${hour} >= ${from}`]
    : [sql`${hour} >= ${from}`, sql`${hour} < ${to}`];
}

/**
 * Everything that makes a screening match one listing day: its date and
 * time of day (one UTC window, not started yet), the freshness rule and the
 * filters. Null when nothing can match (e.g. "this morning" in the
 * afternoon). Shared by What's on and film pages, so their counts agree.
 */
export function dayConditions(filters: ListingFilters, now: Date): SQL | null {
  const window = screeningWindow({
    date: filters.date,
    timeOfDay: filters.time,
    now,
  });
  if (!window) return null;
  return and(
    gte(screenings.startsAt, window.from),
    lt(screenings.startsAt, window.to),
    freshScreenings(now),
    ...selectionConditions(filters),
  ) as SQL;
}
