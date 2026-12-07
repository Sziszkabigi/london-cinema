# Known limitations and technical debt

Updated at the end of Phase 3 (the user interface on seed data). Items are
grouped by the phase expected to address them.

## Phase 4: ingestion (real data)

- **The data is fake.** Every screening comes from the local seed, and the
  booking links point to `example.com`. Real listings arrive with the
  Clusterflick ingestion (ADR 0001), which must follow the sync rules in ADR 0002.
- **The venue list is curated in code** (`src/db/seed/data.ts` for now). It
  moves to `src/config/venues.ts`, with `venue_sources` mappings, when
  ingestion is built.
- **Late-night screenings:** a London "day" runs from midnight to midnight, so
  a 00:30 screening is listed on the following day. Cinemas often list it
  under the previous evening. Revisit once real data shows how common these
  are.

- **Same programme, several cinemas:** programmes (double bills) are keyed
  by each venue's own event, so the same programme at three cinemas has three
  pages (e.g. "The Lord of the Rings Trilogy (Extended Editions)" on
  2026-12-01). A future UI step could group them for discovery without
  merging their identities (ADR 0003, decision 6).
- **Unmatched films are matched by title** (except generic titles such as
  "Secret Screening", which are never merged). Two different films with the
  same non-generic title would share a page; runs warn when runtimes or
  certificates disagree. A manual overrides list is future work (ADR 0003,
  decision 6).
- **Shorts packages with an incomplete list of matched films** could merge
  with a different package of the same matched shorts; runs warn when their
  titles look unrelated.
- **Old film URLs can stop working** when an unmatched film's screenings move
  to an existing TMDB film. Redirects are future work.

- **Very large pages with real data** (e.g. 16 MB of HTML for a film with
  7,620 upcoming showtimes). Requirements for a separate UI and performance
  phase: [docs/plans/ui-performance.md](plans/ui-performance.md).
- **Deleted films' URLs return 404** (after 90 days unseen with no
  screenings). Redirects, `410 Gone` and a sitemap of current films are
  future work (ADR 0003, decision 13).
- **Scheduled imports are prepared but disabled** until deployment
  ([docs/plans/ingestion-operations.md](plans/ingestion-operations.md)).

## Phase 5: TMDB

- **Posters are typographic placeholders.** `FilmPoster` will show TMDB images
  (with `next/image` and a `remotePatterns` entry for TMDB). Its props won't
  change.
- **No genres, cast, director, trailer, language or ratings yet.** They're
  planned for a later migration, as listed in ADR 0002. (ADR 0002 calls it
  "migration 0001", but that number has since been used for `venues.area`.)
- The TMDB attribution must be added to the footer when TMDB data is shown.

## Deployment

- **No caching.** Every database page renders per request (by design, so
  `next build` needs no database). At deployment, decide between
  `unstable_cache`, Cache Components (`"use cache"`) and CDN caching.
- **`metadataBase`, `rel=canonical`, `sitemap.xml` and `robots.txt`** need
  the production domain. Absolute canonical URLs are a mandatory item of
  `docs/deployment-checklist.md`. Link-preview images (Open Graph) aren't designed yet.
- **The Neon driver choice** (postgres.js through the pooler, or Neon's
  serverless driver) is still open.
- **Commercial use:** Vercel Hobby and the TMDB API terms are non-commercial
  (see the project notes on licensing).

## Testing and tooling

- **No automated browser tests in the repository.** Phase 3 was checked with
  throwaway headless-Chrome scripts: interactions, keyboard, overflow and
  console. Playwright tests in CI would make these repeatable.
- **No automated accessibility checker.** Checks so far are manual and
  heuristic: headings, names, labels, focus and contrast. Adding `axe-core`
  (for example with Playwright) is recommended.
- **The queries have no automated tests** against a database. Only their pure
  helpers are unit-tested. They were verified manually against the seed.
- **There's no CI yet** (GitHub Actions running `pnpm check` and `pnpm build`).

## Product and UX

- **Postcode search** is on the roadmap (README).
- **Search** uses `ILIKE` (substring, no typo tolerance). PostgreSQL trigram
  search (`pg_trgm`) is the natural upgrade. It ignores case but **not
  accents**: "amelie" doesn't find "Amélie" (a possible improvement, in
  `docs/plans/ui-performance.md`, "Future enhancements").
- **Filters can't be combined within a type** (e.g. IMAX _or_ Dolby). One
  value per filter keeps URLs and logic simple.
- **Without JavaScript**, the mobile filter panel can't be opened (search
  and dates still work). Desktop filters work without JavaScript.
- **Dates: a seven-day window** (today and the next six days) on every
  page, by product decision (2026-12-02). There's no calendar; screenings
  further ahead are stored but can't be browsed until they're within seven
  days. A calendar can be added later (plan, Stage 6).
