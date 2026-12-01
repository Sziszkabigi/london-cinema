import "server-only";

import { films, screenings, venues } from "@/db/schema";

/**
 * Column selections shared by the queries, matching the domain types
 * (FilmSummary, VenueSummary, Showtime). Defined once, so every page selects
 * the same fields: a new column is added here and reaches every query.
 */
export const filmSummaryColumns = {
  slug: films.slug,
  title: films.title,
  releaseYear: films.releaseYear,
  runtimeMinutes: films.runtimeMinutes,
  certificate: films.certificate,
  posterPath: films.posterPath,
};

export const venueSummaryColumns = {
  slug: venues.slug,
  name: venues.name,
  chain: venues.chain,
  area: venues.area,
  neighbourhood: venues.neighbourhood,
};

export const showtimeColumns = {
  id: screenings.id,
  startsAt: screenings.startsAt,
  // `screen` is deliberately not selected: it's internal and never shown
  // (ADR 0003, decision 5), so it can't reach a page or its payload.
  bookingUrl: screenings.bookingUrl,
  soldOut: screenings.soldOut,
  formats: screenings.formats,
  subtitled: screenings.subtitled,
  audioDescribed: screenings.audioDescribed,
  hardOfHearing: screenings.hardOfHearing,
  relaxed: screenings.relaxed,
  babyFriendly: screenings.babyFriendly,
  notes: screenings.notes,
};
