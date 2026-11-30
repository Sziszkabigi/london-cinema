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
- `areas.ts`: area ids (stored in `venues.area` and used in URLs) and their
  display labels. Add new areas here.
- `formats.ts`: display labels for format ids ("dolby-cinema" → "Dolby
  Cinema").

**Rules**

- No imports from any other `src/` module, and no framework or database code.
- Only pure functions (same input → same output, no network or I/O), so
  everything here is easy to unit test.
