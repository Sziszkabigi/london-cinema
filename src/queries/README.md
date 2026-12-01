# queries

Read-only database queries used by the website. Pages call these instead of
writing SQL.

- `whats-on.ts`:
  - `getWhatsOn(filters, now)`: one London day's screenings matching the
    filters, grouped film → cinema → showtimes. The search (`q`) matches the
    film title or the cinema name.
  - `getWhatsOnFilterOptions(filters, now)`: the cinemas, areas and formats
    that actually have screenings that day, plus the currently selected
    values, so a dropdown never hides an active filter.
- `film.ts`:
  - `getFilmBySlug(slug)`: wrapped in React's `cache()`, so a page and its
    `generateMetadata` share one query per request.
  - `getUpcomingScreenings(filmId, now)`: every future screening, grouped by
    London date, then cinema.
- `films.ts`: `listFilmsShowing({ q }, now)`: films with upcoming
  screenings, with their cinema count (`GROUP BY` and `COUNT(DISTINCT)`) and
  their next screening (`DISTINCT ON`). The two queries run in parallel.
- `cinemas.ts`: `listVenues()`, `getVenueBySlug(slug)` (cached per request),
  `getNextScreeningAt(venueId, from, now)` for the cinema page's empty state,
  and `hasFreshListings(venueId, now)` for its "temporarily unavailable"
  state.
- `freshness.ts`: `freshScreenings(now)`, the shared staleness condition.
  The cinema page's listings reuse `getWhatsOn({ date, cinema })`.
- `columns.ts`: the shared column selections (film, venue, showtime) that
  match the domain types. Add new columns here and every query gets them.
- `escape-like.ts`: escapes `%` and `_` in search text for `ILIKE`.

**Rules**

- Every query module starts with `import "server-only"`. Importing it from a
  Client Component then fails the build, so database code can't reach the
  browser. To run a query module outside Next.js (e.g. a check script), use
  `tsx --conditions=react-server`.
- Read-only: no inserts, updates or deletes (writes belong to `ingest`).
- Return `domain` types, so pages never depend on table shapes.
- Take `now` as a parameter instead of reading the clock inside, so results
  are predictable and testable.
- **Freshness** (ADR 0003, decision 8): every query that
  returns screenings, or counts or lists things based on them, hides venues
  whose last complete sync is older than `freshnessCutoff(now)`
  (`src/domain/freshness.ts`). One shared condition, used everywhere, so
  pages never disagree. It hides, never deletes. Only the development seed
  (source exactly `seed`) is exempt; the SQL must match
  `isScreeningSourceFresh()`.
- Put the logic in pure, unit-tested functions in `src/domain`: time windows
  (`screeningWindow`) and grouping (`groupFilmListings`). Keep the SQL simple
  and index-friendly: filter on a `starts_at` range, never on expressions like
  `extract(hour ...)`.
- Integration tests (`*.db.test.ts`, `pnpm test:db`) run the real queries
  against the test database, e.g. `freshness.db.test.ts`.
