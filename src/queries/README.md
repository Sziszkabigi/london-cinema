# queries

Read-only database queries used by the website. Pages call these instead of
writing SQL.

- `whats-on.ts`:
  - `getWhatsOn(filters, now)`: one London day's screenings matching the
    filters (`ListingFilters`), grouped film → cinema → showtimes. **OR
    within a filter, AND between filters:** any selected area, any selected
    cinema, plus format, time of day and search (film title or cinema
    name). Used by What's on and cinema pages (`cinemas: [slug]`).
  - `getListingFilterOptions(filters, now)`: every region (with whether it
    has screenings that day); every cinema **in the selected areas** with
    region, neighbourhood and whether it has screenings that day (selected
    cinemas always included); and formats on the day. Not narrowed by time,
    format or search, so the controls stay stable.
  - `getVenueDirectory()`: every venue's name and region (cached per
    request), for chips; `getVenueRegions()` derives from it.
  - `getVenueRegions()`: every venue's region (cached per request), for
    `reconcileSelections` (drops unknown cinemas and cinemas outside the
    selected areas) before querying.
- `film.ts`:
  - `getFilmBySlug(slug)`: wrapped in React's `cache()`, so a page and its
    `generateMetadata` share one query per request.
  - `getFilmDay(filmId, filters, now, until)`: a film's screenings on one
    date (Stage 8): one page of cinemas (15, or every selected cinema),
    ranked by screenings, then name, then id; counts for the whole day;
    how many days of the window (to `until`) have matching screenings.
    Only the page's showtimes are loaded.
- `films.ts`:
  - `getFilmsListPage({ q, page }, now, until)`: one page of the Films list
    (Stage 9): 48 films with screenings from `now` to `until` (the end of
    the seven-day window), title search only. One row per matching film
    (summary and cinema count) gives the total and the order (ranked in
    TypeScript, `rankFilmsList`); the next screening (`DISTINCT ON`,
    earliest, then the first stored) is loaded for the page's films only.
    Search is case-insensitive but not accent-insensitive (that needs the
    `unaccent` extension).
- `whats-on.ts` (dates):
  - `getNextScreeningDate(filters, now, until)`: the first later London
    date with a visible screening matching the filters (time of day on any
    day) before `until` (the end of the seven-day window), for empty days
    on What's on and cinema pages. One indexed query.
- `whats-on.ts` (What's on pages, Stage 7):
  - `getWhatsOnPage(filters, now)`: one page of 20 films with the cinemas
    each card shows (at most 6, or every selected cinema), how many are
    hidden, and totals for the whole result set. Three small queries:
    screenings per film (totals and order), per cinema for the page's
    films, then the showtimes of the cinemas shown only. Ranking uses the
    en-GB collator in TypeScript (PostgreSQL can't ignore accents without
    the `unaccent` extension).
  - `getHiddenCinemas(filters, filmSlug, now)`: the rest of a card's
    cinemas, in the same order, for `GET /api/whats-on/cinemas` (read-only,
    `src/app/api/whats-on/cinemas/route.ts`).
- `conditions.ts`: the listing filters as SQL conditions
  (`selectionConditions`, `timeOfDayCondition`), shared by What's on, film
  pages and the next-date query, so they never disagree.
- `cinemas.ts`: `listVenues()`, `getVenueBySlug(slug)` (cached per request)
  and `hasFreshListings(venueId, now)` for the cinema page's "temporarily
  unavailable" state.
- `freshness.ts`: `freshScreenings(now)`, the shared staleness condition.
  The cinema page's listings reuse `getWhatsOn({ date, cinemas: [slug] })`.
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
