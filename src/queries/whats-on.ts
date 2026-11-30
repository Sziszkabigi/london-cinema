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
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { areaLabel, type AreaId } from "@/domain/areas";
import { formatLabel } from "@/domain/formats";
import { type FilmListing, groupFilmListings } from "@/domain/listings";
import { screeningWindow } from "@/domain/time-of-day";
import type {
  WhatsOnFilterOptions,
  WhatsOnFilters,
} from "@/domain/whats-on-filters";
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

/**
 * Choices for the filter controls: the cinemas, areas and formats that
 * actually have screenings on the chosen day (from now on), so options don't
 * lead to empty pages. Deliberately not narrowed by the other filters, which
 * keeps the controls stable while you change them.
 *
 * The currently selected values are always included, even with no screenings
 * that day. Otherwise, after changing the date, a dropdown would show "All
 * cinemas" while a cinema filter was still active.
 */
export async function getWhatsOnFilterOptions(
  filters: WhatsOnFilters,
  now: Date,
): Promise<WhatsOnFilterOptions> {
  const window = screeningWindow({ date: filters.date, now });
  const db = getDb();

  let venueRows: { slug: string; name: string; area: AreaId | null }[] = [];
  let formatIds: string[] = [];

  if (window) {
    const inWindow = and(
      gte(screenings.startsAt, window.from),
      lt(screenings.startsAt, window.to),
    );
    // Two small independent queries, run in parallel.
    const [venueResult, formatResult] = await Promise.all([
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
    venueRows = venueResult;
    formatIds = formatResult.map((r) => r.format);
  }

  // Keep the selected cinema in the list (look up its name if needed).
  if (filters.cinema && !venueRows.some((v) => v.slug === filters.cinema)) {
    const [selected] = await db
      .select({ slug: venues.slug, name: venues.name, area: venues.area })
      .from(venues)
      .where(eq(venues.slug, filters.cinema))
      .limit(1);
    if (selected) venueRows.push(selected);
  }
  const areaIds = new Set(venueRows.flatMap((v) => (v.area ? [v.area] : [])));
  if (filters.area) areaIds.add(filters.area);
  if (filters.format && !formatIds.includes(filters.format)) {
    formatIds.push(filters.format);
  }

  const byLabel = new Intl.Collator("en-GB", { sensitivity: "base" });
  return {
    cinemas: venueRows
      .map(({ slug, name }) => ({ slug, name }))
      .sort((a, b) => byLabel.compare(a.name, b.name)),
    areas: [...areaIds]
      .map((id) => ({ id, label: areaLabel(id) }))
      .sort((a, b) => byLabel.compare(a.label, b.label)),
    formats: formatIds
      .map((id) => ({ id, label: formatLabel(id) }))
      .sort((a, b) => byLabel.compare(a.label, b.label)),
  };
}
