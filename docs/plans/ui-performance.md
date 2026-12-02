# Plan: UI and performance with real data

- **Status:** Approved 2026-12-01 with the decisions below. Stage 0 is in
  progress; nothing else is implemented.
- **Out of scope:** TMDB (Phase 5), database and ingestion changes.
- **Constraints:**
  - keep the current visual design, film identities, URLs (old links keep
    working) and booking links;
  - every future screening stays reachable, including ones a year ahead.

## Baseline (2026-12-01, production build, local database with real data)

Measured with the script from Stage 0. "React data" is the copy of the page
that Next.js embeds for client-side navigation: every rendered element costs
bytes twice.

| Page                                                 | HTML     | Gzip   | React data | Elements | Time   |
| ---------------------------------------------------- | -------- | ------ | ---------- | -------- | ------ |
| What's on, today (evening)                           | 1.82 MB  | 100 KB | 58%        | 8,438    | 0.09 s |
| What's on, tomorrow (2,005 showtimes)                | 5.25 MB  | 241 KB | 58%        | 22,506   | 0.21 s |
| /films (574 films)                                   | 2.42 MB  | 102 KB | 61%        | 13,740   | 0.18 s |
| Film: Avengers: Doomsday (7,649 showtimes, one year) | 16.34 MB | 536 KB | 58%        | 63,067   | 0.48 s |
| Film: Bear Hunt package (28 showtimes)               | 0.15 MB  | 15 KB  | 59%        | 633      | 0.04 s |
| /cinemas                                             | 0.13 MB  | 16 KB  | 60%        | 711      | 0.01 s |
| Cinema day (ODEON Leicester Square)                  | 0.13 MB  | 15 KB  | 60%        | 519      | 0.04 s |

JavaScript on first load: 9 files, 183 KB (gzip).

**What the data looks like:**

- The busiest day has 2,216 showtimes. Tomorrow has 71 films.
- The busiest film-day is Avengers on 16 Dec: **1,061 showtimes at 66
  cinemas**. 162 film-days have more than 20 cinemas.
- Avengers has **0 screenings in the next 7 days**. All of them fall on 19
  dates from its release onwards.
- **301 of 575 films only have screenings more than 30 days ahead.**
- Screenings run to 8 Dec 2027, across 157 dates.
- **Today, What's on and cinema pages can't reach dates beyond 14 days**
  (`DATE_RANGE_DAYS = 14`). Film pages show the whole year at once.

## Performance targets (measured by Stage 0's script, same conditions)

| Page (worst case)                                     | HTML               | Gzip    | Elements |
| ----------------------------------------------------- | ------------------ | ------- | -------- |
| What's on, busiest day, page 1, no filters            | ≤ 600 KB           | ≤ 60 KB | ≤ 4,000  |
| Film page, busiest film-day (Avengers 16 Dec), page 1 | ≤ 600 KB           | ≤ 60 KB | ≤ 4,000  |
| /films, page 1                                        | ≤ 400 KB           | ≤ 40 KB | ≤ 2,500  |
| Small pages (cinema day, Bear Hunt, /cinemas)         | no worse than +10% |         |          |

Also:

- JavaScript on first load ≤ 200 KB gzip (+17 KB budget for the new
  filters; no new runtime libraries).
- Every page in a full sweep returns 200 in ≤ 250 ms (local production
  build).
- **Reachability: 100%.** A sweep that follows only the UI's links reaches a
  booking link for every future screening in the database.
- No horizontal overflow at 320, 375, 768 or 1280 px.
- No serious or critical accessibility violations (axe, if Stage 1 is
  approved).
- Everything usable without JavaScript.

## Stages

Each stage is small, testable on its own, and ends with `pnpm check`,
`pnpm test:db`, the build, a measurement run, and a stop for review.

### Stage 0: Measurement script (tooling only)

- `scripts/measure-pages.ts` (`pnpm measure`), with no new dependencies. For
  a fixed list of URLs, including the worst cases above (chosen
  dynamically: the busiest day and film-day), it reports HTML, gzip, React
  data share, elements and time, and can save JSON to compare runs.
- A reachability sweep (`pnpm measure --reachability`) used from Stage 6
  on.
- **Accept:** reproduces the baseline within ±5%.
- **Done (2026-12-01):** `pnpm measure` (`scripts/measure-pages.ts`,
  helpers tested in `scripts/lib/`). Baseline saved in
  `docs/plans/measurements/baseline.json`. A second run reproduced it
  exactly (0% change). The reachability sweep found **33,485 of 33,485**
  bookable future screenings' booking links (1,654 pages crawled in 13 s).

### Stage 1: Browser tests and accessibility checks (needs approval: dev dependencies)

- `@playwright/test` and `@axe-core/playwright` as **local dev
  dependencies** (Chromium only), as agreed earlier ("axe-core later as a
  local dev dependency with CI").
- Tests run against the seed data. A CI job seeds a throwaway database,
  builds and starts the app, then runs: smoke tests, no-JavaScript checks,
  keyboard flows, and axe (no serious or critical violations).
- **Accept:** green locally and in CI, with the baseline UI passing (or its
  issues listed).
- **Done (2026-12-01):**
  - `@playwright/test` 1.65.1 and `@axe-core/playwright` 4.14.0 (dev only,
    exact versions, at least 7 days old);
  - `pnpm test:e2e`, with 33 tests in `e2e/`;
  - an isolated `<db>_e2e` database: guarded, never reset if it holds real
    data, seeded deterministically;
  - a CI job (`e2e`, with Playwright's Chromium).
- **Findings in the current UI** (recorded as known issues, not fixed in
  Stage 1):
  1. **Without JavaScript, all main content stays a skeleton.** Filters and
     listings are inside `<Suspense>` and are revealed by an inline script.
     On mobile, the filter panel also needs JavaScript to open. Tests are
     marked `test.fail`. **Proposed: fix before Stage 4** (a "Stage 1b").
     Either render listings without streaming (pages take 20–200 ms, so the
     skeletons add little), or keep streaming only where JavaScript is
     certain.
  2. **Showtime buttons fail WCAG 2.5.3 (Label in Name)**, flagged serious
     by axe: the visible "13:00 IMAX" isn't a continuous part of the name
     "Book 13:00, … IMAX (opens in a new tab)". Listed in
     `KNOWN_A11Y_ISSUES`; fix planned in Stage 10, or earlier with 1b.

### Stage 1b: Works without JavaScript; WCAG 2.5.3 (Done 2026-12-01)

- **Pages render completely before they're sent:** no `<Suspense>`
  streaming around main content on What's on, Films, Cinemas, film and
  cinema pages. The data queries still run in parallel. The unused skeleton
  components were removed, and CLAUDE.md's loading-state rule was updated.
  Real 404s and the error pages are unchanged.
- **Mobile filter panel without JavaScript:** a one-line script in `<head>`
  adds `js` to `<html>` before paint. Only then does CSS collapse the panel
  behind the "Filters" toggle. Without JavaScript the toggle is hidden and
  the panel, with its "Apply filters" button, is shown.
- **WCAG 2.5.3 Label in Name:** booking links and date pills no longer use
  `aria-label`. Their names come from their content, starting with exactly
  what's visible, then visually hidden context, e.g. "13:00 IMAX, book Dune:
  Part Two at Vue Islington (opens in a new tab)" and "Thu 3 Dec, Thursday
  3 December". Badges keep their short text and add the meaning: "SUB
  (Subtitled)" (`badgeExpansion`). The date pills had the same issue; it
  was hidden behind the showtime one until that was fixed.
- **Verification:**
  - all 38 browser tests pass with no expected-failure markers and an empty
    known-issues list;
  - `pnpm measure`: every page the same or smaller (−1% to −13%, plus time
    of day); JavaScript unchanged (182 KB);
  - reachability 100% (33,354 of 33,354);
  - the real-data database is unchanged.

### Stage 2: Filter model (pure domain, no visible change)

- `WhatsOnFilters` gets `areas: RegionId[]`, `cinemas: string[]` and
  `page?: number`. Areas are unrestricted (all 7 can be selected), and
  "All cinemas" stays the default. Old single-value URLs (`?area=north`, `?cinema=x`) still
  work.
- **Canonical URLs:** repeated parameters (`?area=north&area=north-west`),
  areas in `REGION_IDS` order, cinemas sorted, duplicates removed. Caps: 7
  areas and **20 cinemas** (extra values dropped). Invalid values are
  dropped, never thrown.
- **Compatibility:** `pruneSelections(filters, venueRegion)` drops selected
  cinemas outside the selected areas.
- **Accept:** unit tests for parsing, canonical order, caps, old URLs and
  pruning.

- **Done (2026-12-01):** `src/domain/listing-filters.ts` with 41 unit
  tests: parsing, normalising, canonical URLs, reconciling areas and
  cinemas, toggles and clears, the page parameter. Not used by pages yet.
- Notes for Stage 3:
  - **canonical order:** generated URLs put `area` before `cinema`
    (matching the filter order). Old URLs in either order parse to the same
    selection;
  - **unknown or incompatible cinemas** are dropped by
    `reconcileSelections`, which needs the map of all venues to regions.

### Stage 3: Queries for multi-select (no visible change)

- Within one filter, values are combined with OR; different filters are
  combined with AND. A venue matches if it's among the selected cinemas or,
  when no cinema is selected, in one of the selected areas. Uses
  `IN (...)` on indexed columns. The freshness rule is unchanged.
- Filter options return every cinema with its region, its neighbourhood,
  and whether it has screenings that day (for search, grouping and "no
  screenings" hints), plus areas with counts.
- **Accept:** database tests for each combination, pruning on the server,
  and freshness still applied.

- **Done (2026-12-02):**
  - `getWhatsOn` and `getListingFilterOptions` use `ListingFilters`, and
    `getVenueRegions` feeds server-side `reconcileSelections` on What's on;
  - the old single-select model was removed (its tests moved);
  - 23 new database tests and 6 new browser tests;
  - **interim UI**, until Stage 4: dropdowns still select one value. When a
    URL selects several, a dropdown shows "2 cinemas" and keeps them;
    changing another dropdown only changes that filter. Without JavaScript,
    the URL also carried the dropdown's `__several__` value, which the
    server ignored (removed in Stage 4).

### Stage 4: Filter UI

- **Order everywhere: Area → Cinema → Time → Format**, the same in the
  mobile panel.
- **Area:** a multi-select checkbox group inside a disclosure
  (`<details>`), whose summary shows the selection ("North, North West").
- **Cinema:** a disclosure with a **search box that narrows a checkbox list
  grouped by region**. Typing only filters the options on the client; it
  never triggers navigation or reloads results. The list shows only cinemas in the selected areas.
  The number of matches is announced politely to screen readers. Native
  checkboxes are recommended over a custom ARIA combobox: more robust for
  keyboards and screen readers, and they work without JavaScript.
- **Selected cinemas and areas** appear as removable chips. Each filter has
  "Clear", plus "Clear filters" for everything.
- **Time and Format** stay single selects.
- **Applying changes:**
  - desktop: automatic, after a short pause (about 400 ms, so several
    clicks become one navigation);
  - mobile: a "Show results" button in the panel;
  - no JavaScript: a GET form with "Apply".
- **Accessibility:** `fieldset` and `legend`, visible focus, Escape closes a
  disclosure and returns focus, touch targets of at least 44 px, works from
  320 px.
- **Accept:** e2e tests for keyboard and no-JS use; screenshots at four
  widths; JavaScript budget kept.
- **Done (2026-12-02):**
  - `FilterBar` rewritten; `MultiSelectMenu` (`<details>` dropdown) is new.
    Area and Cinema are checkbox menus, and the Cinema search (no `name`,
    Enter does nothing) only filters the list in the browser.
  - Changing areas deselects cinemas outside them at once
    (`cinemasWithinAreas`); removing an area chip does the same. At 20
    cinemas the other boxes are disabled, with a message.
  - Without JavaScript the panels stay in the page flow (they float only
    with JavaScript, which can close them), so "Apply filters" is never
    covered.
  - **Canonical redirect:** What's on redirects (307) any non-canonical URL
    (no-JS form submits, reordered or duplicate parameters, invalid or
    incompatible values, today's date written out) to
    `listingFiltersHref`. The `__several__` workaround is gone.
  - The toggles' accessible names include the label ("Area, North, West");
    the visible label above is `aria-hidden`.
  - Tests: 52 browser tests (filters rewritten; axe with each menu open),
    391 unit tests, 75 database tests. `pnpm measure`: JavaScript 185 KB
    gzip (+1%), pages unchanged; reachability 100%.
  - Follow-ups after review:
    - the Area menu always lists all seven areas, with or without
      screenings that day;
    - standard UTM parameters (`utm_source`, `utm_medium`, `utm_campaign`,
      `utm_term`, `utm_content`, `utm_id`) survive the canonical redirect,
      after the filters (`src/domain/tracking-params.ts`). They never
      affect filters, links or the canonical path. A `rel=canonical` tag
      needs an absolute URL (`metadataBase`, the production domain), so it
      comes with deployment, built from `listingFiltersHref` (no UTMs);
    - a browser test of the 20-cinema limit on isolated fixture data
      (`e2e/fixtures.ts`).

### Stage 5: Selections survive navigation

- Date links, the search form, pagination, empty-state links and filter
  changes all carry the current selections. Only compatible ones are kept:
  deselecting an area drops its cinemas. A selected cinema with no
  screenings on the new date stays selected, with an explanatory empty
  state.
- **From What's on to film and cinema pages:** film and cinema links carry
  the date and the compatible filters:
  - film page: date, areas, cinemas, time and format;
  - cinema page: date, time and format (the cinema is fixed, so areas and
    cinemas don't apply).

  Those pages show active filters as removable chips, with "Show all"
  clearing them.

- **Accept:** unit tests for every link builder; e2e: select → change date
  → search → open a film → date and filters intact.
- **Done (2026-12-02):**
  - `src/domain/listing-links.ts` builds every link that carries
    selections (date, search, pagination, film, cinema, chips, "Show all",
    empty-state actions, canonical redirects); 19 unit tests.
  - Film pages apply areas, cinemas, time (London hours, any day) and
    format (`getUpcomingScreenings` filters, 5 new database tests). The
    date is kept for links back; links from What's on jump to that day
    (`#day-…`). One date at a time remains Stage 8.
  - Cinema pages apply time and format. Both pages show chips with "Show
    all", redirect to their canonical URL (keeping UTMs), and are
    `noindex, follow` when parameterised.
  - What's on's empty state keeps the selections: "Try <next day>", "Any
    time of day", "All formats", "Clear search", then "Clear filters"; a
    selected cinema with nothing that day stays selected and is named.
  - Back/forward: the search box resyncs from the URL (the filter bar
    already did).
  - Pagination (Stage 7) will use `pageHref`, which keeps every selection.
  - `e2e/navigation.spec.ts`: 18 browser tests (desktop, mobile, no
    JavaScript), plus axe on filtered film and cinema pages and the empty
    state.
  - Absolute canonical URLs: `docs/deployment-checklist.md` (option A).

### Stage 6: Dates across the whole range

- The selectable range runs from today to **the last date with screenings**
  (from the database, capped at 400 days). Today's limit of 14 days is
  removed.
- Mobile keeps the swipeable row of 14 days and gains the "More dates"
  calendar (today it's desktop only). Desktop keeps 7 days plus the
  calendar. Both get previous and next day arrows.
- The native date picker uses `min` and `max`. Without JavaScript, a small
  GET form with a date field and "Go".
- **Today is the default everywhere** (London time), including film pages.
- An empty day (on What's on, a film page or a cinema page, with the
  current filters) shows a clear empty state: "Nothing on Tue 1 Dec. Next
  screenings: Wed 16 Dec", with a direct link. It's the next date with
  matching screenings, computed by one indexed query.
- **Accept:** 8 Dec 2027 is reachable through the UI; out-of-range dates
  fall back to today.

### Stage 7: What's on, paginated

- **20 films per page** (`?page=2`), in the current order (most showtimes
  first). "Showing 1–20 of 71 films", with numbered pages and previous and
  next links that keep all filters.
- **Each card shows up to 4 cinemas** at first. **"Show all cinemas (N)"
  loads the rest on demand, in place,** without leaving the page:
  - With JavaScript, a small Client Component fetches the remaining
    cinemas' showtimes from a read-only route (validated parameters; the
    same query, filters and freshness rule) and renders them with the same
    showtime components. Focus moves to the first newly loaded cinema, and
    a polite live region announces how many were added.
  - Without JavaScript, the control is a link to the film's page for that
    date and those filters.
  - **Nothing hidden is preloaded:** the remaining screenings aren't in the
    page until asked for.
- Estimated for tomorrow: page 1 has 210 showtimes in 80 cinema rows,
  instead of 2,005.
- **Accept:** the What's on target is met; the reachability sweep passes.

### Stage 8: Film pages by date

- **One date at a time, defaulting to today** (London time). There's no
  automatic jump: Avengers today shows "No screenings today. Next
  screenings: Wed 16 Dec", with a direct link.
- The standard date selector over the whole range, plus "next date with
  screenings" and "previous date with screenings" links for this film, so
  long runs are quick to step through (157 dates at most).
- A summary line, e.g. "66 cinemas on Wed 16 Dec · screenings on 19 dates
  until 3 Jan".
- The same Area filter as What's on (reused).
- Cinemas sorted by region, then name, **15 per page** within a day (the
  busiest film-day has 66).
- URLs: `/films/<slug>?date=…&area=…&page=…`. The plain `/films/<slug>`
  (today) stays canonical and keeps working.
- **Measured worst case:** the busiest film-day page (Avengers on its
  busiest date, page 1).
- **Accept:** the film page target is met; every film-day and page is
  reachable.

### Stage 9: Films list, paginated

- **48 films per page**, with search across all films and the next
  screening shown as now. Page links keep the search.
- **Accept:** the /films target is met; every film is reachable through the
  pages.

### Stage 10: Leaner markup

- Move the long, repeated utility classes of showtime buttons and cards into
  a few component classes (Tailwind `@layer components`). The pixels stay
  identical (checked with screenshot diffs at four widths).
- Remove purely decorative wrappers, and keep Client Component props
  minimal.
- **Accept:** byte reduction measured with no visual difference; all
  targets met.

### Stage 11: Accessibility, responsive checks and docs

- axe (or the manual checklist), keyboard-only and no-JS passes, screenshots
  at 320, 375, 768 and 1280 px, the final measurement table, and updates to
  the README, component docs and known limitations.

## Search engines

- Filtered, dated and paginated pages keep `robots: noindex, follow`.
- `/films/<slug>` and `/cinemas/<slug>` stay canonical (a `rel=canonical`
  link on parameterised versions). The tags need absolute URLs, so they are
  added at deployment: a mandatory item of `docs/deployment-checklist.md`.
- Pagination uses real links, so everything stays crawlable without
  JavaScript.

## Decisions (2026-12-01)

- **Testing:** Playwright and axe approved as development dependencies.
  The targets and acceptance criteria above are approved.
- **Page sizes:**
  - What's on: 20 films per page, with up to 4 cinemas per card at first;
  - film pages: 15 cinemas per page;
  - /films: 48 films per page.
- **"Show all cinemas" loads on demand,** without leaving the results page.
  Hidden screenings are **not** preloaded into the page.
- **Filters:**
  - applied automatically on desktop, with "Show results" on mobile;
  - the Cinema picker is a searchable checkbox list;
  - **typing in its search box only narrows the options; it never refreshes
    the results**;
  - at most **20 individually selected cinemas**; "All cinemas" and area
    filtering stay unrestricted (all 7 areas can be selected).
- **Dates:**
  - **today (London time) is the default date** on What's on, film pages
    and cinema pages when no date is chosen;
  - pages **never jump automatically** to a film's first screening date;
  - with nothing on today or on the chosen date, a clear empty state shows
    **the next date with screenings, with a direct link** to it;
  - going from What's on to a film or cinema page **keeps the date and the
    compatible filters**;
  - every future screening stays reachable, months ahead included.
