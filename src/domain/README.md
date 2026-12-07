# domain

The core types and pure helpers of the app: `Venue`, `Film`, `Screening`, and
helpers such as converting times to London time.

- `london-time.ts`: converting between London wall-clock times ("19:30") and
  exact instants, handling GMT and BST correctly. Use it whenever a time is
  shown to users or read from a source.
- `listings.ts`: the types pages work with (`FilmListing`, `Showtime`, ...),
  plus `groupFilmListings`, which turns flat rows into film → cinema →
  showtimes, ordered by popularity, then name, then time.
- `time-of-day.ts`: the morning, afternoon, evening and late buckets, plus
  `screeningWindow`, which turns date + time of day + now into one exact UTC
  range and hides screenings that have already started.
- `whats-on-filters.ts`: shared URL parsing for listing pages: the date
  (within the selectable range) and the search text.
- `date-range.ts`: the seven-day browsing window (Stage 6): today and the
  next six days, London calendar dates (`browsingWindow`), and the instant
  it ends (`rangeEnd`, London midnight, for queries). Everything takes a
  `DateRange`, so a calendar could widen it later.
- `listing-filters.ts`: the multi-select filter model (Stage 2 of
  docs/plans/ui-performance.md): several areas, up to 20 cinemas, canonical
  URLs (repeated `area`/`cinema` parameters), compatibility between areas
  and cinemas, selection changes, and the filter option types. Old
  single-selection URLs keep working. Used by What's on and cinema pages
  since Stage 3. Also the filter UI helpers shared by server and browser
  (Stage 4): `cinemaChoices`, `cinemasWithinAreas`, `matchesCinemaSearch`
  and `selectionSummary`.
- `whats-on-page.ts`: What's on, paginated (Stage 7): 20 films per page;
  films ranked by matching screenings, then title (en-GB), then id;
  cinemas by screenings, then name, then id; at most 6 cinemas per card
  unless cinemas are selected; page numbers and "Showing 21–40 of 71".
  Film pages (Stage 8): `filmCinemaPage`, 15 cinemas per page, or every
  selected cinema.
- `listing-links.ts`: every link that carries selections (Stage 5): What's
  on date, search and page links, film and cinema page links (only the
  selections each page uses), chips, empty-state actions and canonical
  redirects (keeping UTMs). The Films list's URLs (Stage 9):
  `parseFilmsList` and `filmsListHref` (`/films?q=…&page=…`).
- `tracking-params.ts`: standard UTM parameters, kept through What's on's
  canonical redirect (after the filters) but never part of the filters,
  the canonical URL or the links the app builds. Nothing reads them yet.
- `film-screenings.ts`: `FilmDetails` (a film page's film).
- `display.ts`: how things are shown: London times, runtimes, day labels
  (`dayOptions`, `describeDay`), badges and shared notes.
- `films-list.ts`: the Films page, paginated (Stage 9): 48 films per
  page (`FILMS_LIST_PER_PAGE`); `rankFilmsList` orders by that title
  (en-GB, ignoring case and accents, numbers in numeric order), then the
  full title, then film id; `filmsListPageOf` and `withNextScreenings`
  build a page (reusing `pageOf` and `pageCount` from `whats-on-page.ts`).
- `venues.ts`: chain labels, `groupVenuesByRegion`, location labels (`venuePlaceLabel`, `venueLocationLine`), `mapUrl` (a Google Maps
  link; no API key, nothing is sent until clicked).
- `slug.ts`: `isSlug`, the URL slug format check, used before any lookup.
- `regions.ts`: the seven broad London regions (ADR 0003): ids (stored in
  `venues.area` and used in URLs as `?area=`), labels, and the
  postcode → region rule.
- `freshness.ts`: the 3-day staleness rule for listings (ADR 0003).
- `sources.ts`: source names (`seed`).
- `formats.ts`: display labels for format ids ("dolby-cinema" → "Dolby
  Cinema").

**Rules**

- No imports from any other `src/` module, and no framework or database code.
- Only pure functions (same input → same output, no network or I/O), so
  everything here is easy to unit test.
