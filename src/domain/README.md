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
- `whats-on-filters.ts`: validating URL parameters (invalid values are dropped,
  never errors) and building URLs from filters (`whatsOnHref`).
- `film-screenings.ts`: `FilmDetails` and `groupScreeningsByDay`, which groups
  by London date (so a 23:30 BST screening stays on its day), then cinema,
  then time.
- `display.ts`: how things are shown: London times, runtimes, day labels
  (`dayOptions`, `describeDay`), badges and shared notes.
- `films-list.ts`: the Films page. `mergeFilmShowings` sorts by title,
  ignoring a leading "The", "A" or "An".
- `venues.ts`: chain labels, `groupVenuesByArea`, `mapUrl` (a Google Maps
  link; no API key, nothing is sent until clicked) and `cinemaHref`.
- `slug.ts`: `isSlug`, the URL slug format check, used before any lookup.
- `areas.ts`: area ids (stored in `venues.area` and used in URLs) and their
  display labels. Add new areas here.
- `formats.ts`: display labels for format ids ("dolby-cinema" → "Dolby
  Cinema").

**Rules**

- No imports from any other `src/` module, and no framework or database code.
- Only pure functions (same input → same output, no network or I/O), so
  everything here is easy to unit test.
