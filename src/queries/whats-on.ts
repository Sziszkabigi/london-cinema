// Fails the build if this module is ever imported into a Client Component,
// so database code can never end up in the browser bundle.
import "server-only";

import {
  and,
  arrayContains,
  asc,
  eq,
  gte,
  ilike,
  lt,
  type SQL,
  sql,
} from "drizzle-orm";
import { areaLabel, type AreaId } from "@/domain/areas";
import { formatLabel } from "@/domain/formats";
import { type FilmListing, groupFilmListings } from "@/domain/listings";
import { screeningWindow } from "@/domain/time-of-day";
import type { WhatsOnFilters } from "@/domain/whats-on-filters";
import { getDb } from "@/db/client";
import { films, screenings, venues } from "@/db/schema";
import { escapeLikePattern } from "./escape-like";

/**
 * Film listings for the "What's on" page: one London day, matching the
 * filters, grouped film → cinema → showtimes. Screenings that have already
 * started are excluded.
 *
 * `now` is a parameter (not read inside) so callers and tests control "now".
 */
export async function getWhatsOn(
  filters: WhatsOnFilters,
  now: Date,
): Promise<FilmListing[]> {
  const window = screeningWindow({
    date: filters.date,
    timeOfDay: filters.time,
    now,
  });
  if (!window) return [];

  // Build the WHERE clause from the active filters only. The time range comes
  // first: it's the selective, indexed condition (screenings_starts_at_idx).
  const conditions: SQL[] = [
    gte(screenings.startsAt, window.from),
    lt(screenings.startsAt, window.to),
  ];
  if (filters.q) {
    conditions.push(ilike(films.title, `%${escapeLikePattern(filters.q)}%`));
  }
  if (filters.cinema) conditions.push(eq(venues.slug, filters.cinema));
  if (filters.area) conditions.push(eq(venues.area, filters.area));
  // formats @> '{imax}': the screening's formats array contains this format.
  if (filters.format) {
    conditions.push(arrayContains(screenings.formats, [filters.format]));
  }

  // One query: each row is one screening with its film and venue. Selecting
  // nested objects makes Drizzle return them in the ShowtimeRow shape.
  const rows = await getDb()
    .select({
      film: {
        slug: films.slug,
        title: films.title,
        releaseYear: films.releaseYear,
        runtimeMinutes: films.runtimeMinutes,
        certificate: films.certificate,
        posterPath: films.posterPath,
      },
      venue: {
        slug: venues.slug,
        name: venues.name,
        chain: venues.chain,
        area: venues.area,
      },
      showtime: {
        id: screenings.id,
        startsAt: screenings.startsAt,
        screen: screenings.screen,
        bookingUrl: screenings.bookingUrl,
        soldOut: screenings.soldOut,
        formats: screenings.formats,
        subtitled: screenings.subtitled,
        audioDescribed: screenings.audioDescribed,
        hardOfHearing: screenings.hardOfHearing,
        relaxed: screenings.relaxed,
        babyFriendly: screenings.babyFriendly,
        notes: screenings.notes,
      },
    })
    .from(screenings)
    .innerJoin(films, eq(films.id, screenings.filmId))
    .innerJoin(venues, eq(venues.id, screenings.venueId))
    .where(and(...conditions))
    .orderBy(asc(screenings.startsAt));

  return groupFilmListings(rows);
}

export type WhatsOnFilterOptions = {
  cinemas: { slug: string; name: string }[];
  areas: { id: AreaId; label: string }[];
  formats: { id: string; label: string }[];
};

/**
 * Choices for the filter controls: only cinemas, areas and formats that
 * actually have screenings on the chosen day (from now on), so no option
 * leads to an empty page. Deliberately not narrowed by the other filters,
 * which keeps the controls stable while you change them.
 */
export async function getWhatsOnFilterOptions(
  date: string,
  now: Date,
): Promise<WhatsOnFilterOptions> {
  const window = screeningWindow({ date, now });
  if (!window) return { cinemas: [], areas: [], formats: [] };

  const inWindow = and(
    gte(screenings.startsAt, window.from),
    lt(screenings.startsAt, window.to),
  );
  const db = getDb();

  // Two small independent queries, run in parallel.
  const [venueRows, formatRows] = await Promise.all([
    db
      .selectDistinct({
        slug: venues.slug,
        name: venues.name,
        area: venues.area,
      })
      .from(screenings)
      .innerJoin(venues, eq(venues.id, screenings.venueId))
      .where(inWindow),
    db
      // unnest() turns each formats array into one row per format.
      .selectDistinct({ format: sql<string>`unnest(${screenings.formats})` })
      .from(screenings)
      .where(inWindow),
  ]);

  const byLabel = new Intl.Collator("en-GB", { sensitivity: "base" });
  const areaIds = [
    ...new Set(venueRows.flatMap((v) => (v.area ? [v.area] : []))),
  ];

  return {
    cinemas: venueRows
      .map(({ slug, name }) => ({ slug, name }))
      .sort((a, b) => byLabel.compare(a.name, b.name)),
    areas: areaIds
      .map((id) => ({ id, label: areaLabel(id) }))
      .sort((a, b) => byLabel.compare(a.label, b.label)),
    formats: formatRows
      .map(({ format }) => ({ id: format, label: formatLabel(format) }))
      .sort((a, b) => byLabel.compare(a.label, b.label)),
  };
}
