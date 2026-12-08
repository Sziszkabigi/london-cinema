# Plan: UI and performance with real data

- **Status:** Approved 2026-12-01 with the decisions below. Stage 0 is in
  progress; nothing else is implemented.
- **Out of scope:** TMDB (Phase 5), database and ingestion changes.
- **Constraints:**
  - keep the current visual design, film identities, URLs (old links keep
    working) and booking links;
  - every screening in the **seven-day browsing window** stays reachable
    (product decision of 2026-12-02, Stage 6). Later screenings are still
    stored and become browsable as the window moves on.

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
| What's on, busiest day, page 1, no filters (\*)       | ≤ 600 KB           | ≤ 60 KB | ≤ 4,000  |
| Film page, busiest film-day (Avengers 16 Dec), page 1 | ≤ 600 KB           | ≤ 60 KB | ≤ 4,000  |
| /films, page 1                                        | ≤ 400 KB           | ≤ 40 KB | ≤ 2,500  |
| Small pages (cinema day, Bear Hunt, /cinemas)         | no worse than +10% |         |          |

(\*) Accepted exceptions on 2026-12-03 (Stage 7): 823 KB uncompressed on
the busiest day and 4,183 elements tomorrow. The goals stay as written;
they're reassessed in Stage 11.

Also:

- JavaScript on first load ≤ 200 KB gzip (+17 KB budget for the new
  filters; no new runtime libraries).
- Every page in a full sweep returns 200 in ≤ 250 ms (local production
  build).
- **Reachability: 100%.** A sweep that follows only the UI's links reaches a
  booking link for every screening in the seven-day browsing window (today
  and the next six days, London time; Stage 6).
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

### Stage 6: The seven-day browsing window

**Product decision (2026-12-02).** The app's main use case is finding a film
to watch **today, tomorrow or at the weekend**, at a convenient cinema. So
every page with dates offers a rolling **seven-day window: today and the
following six days** (London time), and nothing beyond it. This replaces the
original Stage 6 (a calendar over every date with screenings, up to 400
days), which was built and reviewed, then simplified.

- **Window:** `src/domain/date-range.ts` (`browsingWindow`, `rangeEnd`).
  Today is the default everywhere. Dates outside the window (yesterday,
  today + 7, 300 days ahead, impossible dates) fall back to today through
  the canonical redirect, keeping the filters.
- **Date selector:** the seven days as plain links, on every page with
  dates (What's on, cinema pages). Desktop: one row. Phones and tablets: the
  swipeable row, keeping the selected day in view. No calendar, no "More
  dates", no arrows. Works the same without JavaScript.
- **Filters:** changing the date keeps every compatible selection
  (`dateHref`, `cinemaPageHref`).
- **Empty days:** "Nothing on Fri 4 Dec" or "No screenings match your
  filters", with a **"Next screenings: Sat 5 Dec" link to the next date in
  the window** with matching screenings (`getNextScreeningDate`, bounded by
  the window's end; one indexed query). Never an automatic jump, and never a
  date beyond the window: otherwise the text says "No later day in the next
  7 days matches them either" or "…has no other screenings in the next 7
  days". Wording says "next 7 days", never "this week": the window rolls
  and isn't a calendar week.
- **Later dates are never shown, not even as plain text** (decision of
  2026-12-02): a film with nothing in the window says "Not showing in the
  next 7 days" and nothing more. A calendar or a separate "Coming soon"
  feature can be considered if users ask for it.
- **Film pages:** list only the window's days ("Screenings in the next 7
  days"); a film with nothing in the window says "Not showing in the next 7
  days". The single-day layout and per-day pagination stay in Stage 8.
- **Films list:** films with screenings in the window.
- **Data:** ingestion and retention are unchanged; every valid future
  screening is still stored.
- **Measurements:** `pnpm measure` picks its worst cases inside the window,
  and the reachability sweep expects every bookable screening in the window
  (`IN_WINDOW` in `scripts/measure-pages.ts`).

**Accept:**

- `/` is today (London); each page with dates offers exactly 7 days, today
  to today + 6, as links that keep the filters.
- Today + 6 is selectable; today + 7 and later fall back to today.
- No calendar, date input or "More dates" control anywhere.
- Empty-state links stay within the window; a screening beyond it is never
  offered, listed, linked or mentioned (film pages, cinema pages, What's
  on, films list). Messages say "next 7 days", not "this week".
- Works on desktop, mobile, by keyboard and without JavaScript; axe passes.
- Reachability 100% for the window.

**Tests:** unit (the window, month/year ends, leap days, clock changes,
London midnight in GMT and BST, parsing, empty-state actions); database (the
next date within the window, the window's end at London midnight in BST,
filters, time of day, stale venues; film pages and the films list stop at
the window's end); browser (`e2e/dates.spec.ts`: seven days, filters kept,
boundaries, empty days, a fixture screening 300 days ahead that must never
appear, film pages, films list, mobile, keyboard, no JavaScript; axe on the
window's last day and the 320 px selector).

**Adding a calendar later** (if users ask for it): everything takes a
`DateRange`, so the steps are:

1. a wider range, e.g. today to the last date with screenings (a cached
   `max(starts_at)` query, capped);
2. a "More dates" control: the native date picker with `min` and `max`,
   building each link from the page's link for today (in canonical URLs the
   date comes first), plus a small GET form ("Go to date") without
   JavaScript;
3. years in labels for far dates (`needsYear` in `src/domain/display.ts`
   already does this: "Wed 8 Dec 2027");
4. widen `IN_WINDOW` in the measurement script and expect a much longer
   reachability sweep (the full-range version crawled about 31,000 pages).

The reviewed full-range implementation is kept as a local, git-ignored
patch: `backups/stage6-calendar-variant-20261202/`.

- **Done (2026-12-02)**, as above. Shared SQL filter conditions moved to
  `src/queries/conditions.ts` (What's on, film pages and the next-date
  query can't disagree).

### Stage 7: What's on, paginated

Refined 2026-12-02 (product review), before implementation.

**Films**

- **20 films per page** (`?page=2`), with "Showing 1–20 of 71 films",
  numbered pages, and previous and next links that keep the date and every
  filter (`pageHref`, Stage 5). An out-of-range page falls back to page 1
  through the canonical redirect.
- **Order:** by the number of **matching screenings**, descending; then by
  title (alphabetical, `en-GB`, ignoring case and accents); then by a stable
  identifier (the film's id), so the order, and therefore what's on each
  page, never changes between requests.
- "Matching" means: on the selected date, matching every active filter
  (search, areas, cinemas, time, format), not started yet, and from venues
  with fresh listings (the freshness rule). The same conditions as the
  listings themselves (`src/queries/conditions.ts`), so counts and order
  can't disagree with what's shown.
- Pagination happens **in the database** (ordered, `LIMIT 20 OFFSET …`),
  so a page only loads its own films.

**Cinemas within a film card**

- **Order:** by the number of matching screenings of that film, descending;
  then by cinema name (alphabetical, `en-GB`); then by a stable identifier
  (the venue's id).
- **No cinema selected** (including when area, time or format filters are
  active): show **at most 6** matching cinemas.
- **Cinemas explicitly selected:** show **all** selected cinemas with
  matching screenings for that film, **without the six-cinema limit** (at
  most 20 can be selected; Stage 4).
- **"Show all cinemas (N more)"** appears **only when matching cinemas are
  hidden**, and N is exactly how many.
  - With JavaScript: loads the rest **on demand, in place**, in the same
    order, for the same date and filters, from a read-only route
    (validated parameters, the same query, conditions and freshness rule,
    skipping the cinemas already shown). Rendered with the same showtime
    components; focus moves to the first newly loaded cinema, and a polite
    live region announces how many were added.
  - Without JavaScript: a link to the film's page for that date and those
    filters (Stage 5's `filmHref`).
  - **Nothing hidden is preloaded:** the remaining screenings aren't in the
    page until asked for.

**Counts stay accurate whatever is paginated or collapsed**

- The results line ("71 films · 2,005 showtimes") counts the whole result
  set for the date and filters, not just the current page or the visible
  cinemas. It's computed in the database, with the same conditions.
- Each card's counts (e.g. its "N more" cinemas) cover all its matching
  cinemas, shown or hidden.
- The film and cinema counts in the empty state, the filter options and
  the "Next screenings" link are unaffected by pagination.

**Estimate and measurement**

- Tomorrow, page 1: at most 20 films × 6 cinemas = 120 cinema rows (about
  300 showtimes, from today's average of ~2.6 per row), instead of 2,005
  showtimes. Six cinemas instead of four may put the What's on target
  (≤ 600 KB, ≤ 4,000 elements) at risk; it's measured, and if it's missed
  the options are reported before anything else changes.

**Tests**

- Unit: ordering and tie-breakers (equal counts → title → id; cinemas:
  count → name → id), the six-cinema rule with and without selected
  cinemas, "N more" only when cinemas are hidden, page parsing and
  out-of-range pages.
- Database: counts and order per date, per filter and per freshness rule;
  stable pages (no film on two pages, none missing); the hidden cinemas
  route returns exactly the rest, in order.
- Browser: pagination keeps filters (with and without JavaScript); "Show
  all cinemas" in place (focus, announcement, keyboard) and as a link
  without JavaScript; selected cinemas all shown; no button when nothing
  is hidden; axe; CI-equivalent Linux run.

**Accept:** the What's on target is met (or the options are reported); the
reachability sweep passes for the seven-day window; counts match the
database for every tested combination.

- **Done (2026-12-02):**
  - `src/domain/whats-on-page.ts` (ranking, pages, six-cinema rule),
    `getWhatsOnPage` and `getHiddenCinemas` (three small queries: counts
    per film, per cinema for the page's films, then only the shown
    cinemas' showtimes), `GET /api/whats-on/cinemas`, `Pagination`,
    `MoreCinemas`. Ranking sorts the per-film counts in TypeScript with the
    en-GB collator: PostgreSQL can't ignore accents without the `unaccent`
    extension (a schema change); only the page's screenings are loaded.
  - Measured (`measurements/before-stage7.json` → `after-stage7.json`):
    What's on busiest day 5.86 MB → 1.28 MB, 239 → 61 KB gzip, 24,348 →
    5,244 elements, 222 → 73 ms; tomorrow 5.26 MB → 1.34 MB; JavaScript
    185 → 187 KB gzip. Reachability 100% for the window.
  - **Target missed** (≤ 600 KB, ≤ 60 KB gzip, ≤ 4,000 elements): page 1
    has 20 films, 120 cinema rows and 481 showtimes; class names are
    621 KB of the 1,283 KB (305 KB in the markup, 316 KB in the React
    data); each showtime button is 6 elements. Options: A) bring Stage 10
    (leaner markup) forward; B) A plus 4 cinemas per card; C) A plus 15
    films per page; D) revise this page's target.
- **Decisions (2026-12-02, product review):**
  - **Film ordering in TypeScript is accepted** on two conditions, both
    met: only the current page's screening details are loaded (the
    database returns one count per film; screenings only for the page's
    films and the cinemas shown), and the order is deterministic
    (screenings, then en-GB title, then film id; tested in unit, database
    and browser tests).
  - **Option A only** (B, C and D not approved).
- **Stage 7 refinement: Stage 10 markup work done early (2026-12-02):**
  - Component styles (`@layer components` in `globals.css`) for the markup
    repeated hundreds of times per page: showtime buttons, their badges,
    notes and list items, and cinema rows. Each is exactly the utilities
    it replaces.
  - Fewer elements per showtime (6 → 4, or 3 without badges): the wrapper
    `<div>` is gone (the list item stacks button and note), the time is
    the link's own text, and an empty badge line is a CSS pseudo-element.
    The showtime list drops its wrapper when it shows no note. Accessible
    names are unchanged.
  - **Pixels verified:** full-page screenshots of five pages at 320, 375,
    768 and 1,280 px, plus an expanded card, before and after: 20 of 22
    identical; the 2 tallest pages differ only by the capture noise also
    seen between two runs of the unchanged build (the same 4,128 and 4,656
    pixels). Two 1-pixel shifts found on the way (badges inheriting the
    time's tabular figures and line height) were fixed before measuring.
  - **Measured** (`after-stage7.json` → `after-stage7-markup.json`), What's
    on, busiest day: 1.28 MB → **823 KB** (✗ ≤ 600 KB), 61 → **50 KB gzip**
    (✓), 5,244 → **3,970 elements** (✓), 73 → 59 ms. Tomorrow: 1.34 MB →
    858 KB, 5,474 → 4,183 elements. Film and cinema pages, which share the
    showtime components, are 25–41% smaller. JavaScript 187 KB gzip (✓).
  - **Mobile** (throttled phone: 4× CPU, 150 ms RTT, 1.6 Mbps; cold cache;
    median of 5), busiest day: first and largest paint 0.82 → 0.86 s
    (within noise), DOMContentLoaded 974 → 850 ms, load 1.96 → 1.91 s,
    blocking time 99 → 93 ms, DOM 5,260 → 3,986 nodes; transfer ~343 KB,
    now mostly JavaScript and fonts.
  - **Remaining bottleneck** (823 KB): React's copy of the page for
    client-side navigation is 495 KB (60%), inherent to the App Router;
    class names 227 KB, now spread over many small lists (the largest is
    12.5 KB); booking URLs 63 KB and the screen-reader booking text 88 KB,
    both content to keep. Only the uncompressed size is still over target.
  - **Verification note (CI-equivalent Linux runs):** one repeated run
    (`e2e/ci-local.sh … --repeat-each=3`) stalled for about an hour in
    `pnpm install` inside the container, with no output. The timings
    pointed to Docker's VM being paused (e.g. while the Mac slept). It was
    stopped (its containers were removed by the script; the one temporary
    copy left by the hard stop was deleted), the container network was
    checked (npm registry answering in 0.5 s), and the same run passed
    cleanly: 204/204, nothing left behind. Not a test or code problem.
- **Accepted performance exceptions (2026-12-03, product review).** Stage
  7 is complete without further optimisation. The targets above are **not
  changed and not marked as met**: they stay optimisation goals.
  - What's on, busiest day, page 1: **823 KB uncompressed HTML** (goal
    ≤ 600 KB); compressed 50 KB and 3,970 elements meet their goals.
  - What's on, tomorrow, page 1: **4,183 elements** (goal ≤ 4,000) and
    858 KB uncompressed.
  - Why accepted: compressed size, server time (≤ 60 ms) and throttled
    mobile loading (first paint ~0.86 s, load ~1.9 s, ~93 ms blocking) are
    good; meeting the uncompressed goal would cost usability (fewer
    cinemas or films per page) or add complexity, mostly against React's
    own copy of the page (60%).
  - Kept: 20 films per page, the six-cinema limit, and every matching
    explicitly selected cinema.
  - **To be reassessed in Stage 11's final performance review.**

### Stage 8: Film pages by date

Refined 2026-12-03 (product review), before implementation:

- **One date at a time, defaulting to today** (London time), within the
  rolling seven-day browsing window (Stage 6), with the standard seven-day
  date selector. Going from What's on keeps the date and the compatible
  filters (Stage 5).
- **Cinemas, 15 per page,** ordered by the film's matching screenings that
  day (descending), then cinema name (en-GB), then a stable identifier
  (the venue's id), like What's on's cards (Stage 7). Ordering and counts
  use the selected date, the active filters and the freshness rule.
- **Explicitly selected cinemas:** all of them with matching screenings,
  without the 15-cinema limit (one page).
- Only the current page's screening details are loaded.
- Pages keep every compatible filter; a date or filter change starts at
  page 1. A page past the last one redirects to page 1.
- **No matching screenings on the date:** the next matching date in the
  window, as a link ("Next screenings: Sat 5 Dec"), never an automatic
  jump; the existing recovery options stay ("Show all screenings", "See
  what's on today", "All films on this day").
- A summary line, e.g. "66 cinemas · 1,061 showtimes · on 4 of the next 7
  days".
- URLs: `/films/<slug>?date=…&area=…&page=…`. The plain `/films/<slug>`
  (today) stays canonical and keeps working.
- Visual design, accessibility and no-JavaScript behaviour preserved.
- Tests must not depend on the day of the week (e2e/README.md).
- **Measured worst case:** the busiest film-day page in the window, page 1.
- **Accept:** the film page target is met; every film-day and page in the
  window is reachable.
- **Done (2026-12-03):**
  - `getFilmDay` (src/queries/film.ts): one GROUP BY per cinema for the
    day (counts and order), one count of days in the window, then the
    showtimes of the page's cinemas only. `filmCinemaPage` (15 per page,
    or every selected cinema). The old all-days query and its grouping
    helper were removed; their database tests moved to `getFilmDay`.
  - Film page: the seven-day date selector, chips, a day heading with
    "All films on this day", "63 cinemas · 315 showtimes · on 7 of the
    next 7 days", 15 cinemas per page, and the empty states above. Links
    from What's on carry the date and filters but never a page; Stage 5's
    jump anchors (`#day-…`) are gone (one date per page).
  - **Measured** (`measurements/before-stage8.json` → `after-stage8.json`),
    busiest film-day, with the filter bar: 2.66 MB → **263 KB**, 126 →
    **20 KB gzip**, 11,932 → **1,262 elements** (✓ target), 138 → 33 ms.
    Mobile (throttled phone): first paint 1.14 → 0.63 s, DOMContentLoaded
    2.31 → 0.52 s, load 2.31 → 1.81 s, DOM 11,918 → 1,278 nodes. JavaScript
    unchanged (187 KB gzip). Reachability 100% for the window.
  - **Found and fixed during verification:** a hydration race in the
    What's on filter bar (Stage 4). Under load, a filter changed before
    React hydrated showed the new value but was never applied (CI-style
    runs failed "back and forward restore…" 1 in ~2 full runs, never in
    isolation). The filter bar now reads the form once hydrated and applies
    any such change; a browser test holds back the JavaScript to prove it
    (fails without the fix, passes with it).
  - **A second, related race (2026-12-03):** just after hydration, the
    filter bar's `isDesktop` state is still false for a moment, so a
    change then was treated as a mobile change (waiting for "Show results")
    on desktop. Found by a 1-in-258 failure in repeated Linux runs, read
    from the kept report (per-run reports, `e2e/ci-local.sh`). Desktop or
    mobile is now decided at the moment of the change (`matchMedia`).
    Checked by repeated Linux runs without retries (a deterministic test
    would have to fake the browser's media-query timing).
- **Decision (2026-12-03): all four filters on film pages,** in What's
  on's order (Area → Cinema → Time → Format), so people arriving from a
  search engine can refine without going back to What's on.
  - The shared `FilterBar` with a `path` (`/films/<slug>`): the same
    multi-select menus, cinema search, area-dependent cinema choices,
    20-cinema limit, chips and "Clear filters", desktop auto-apply, mobile
    "Show results" and the no-JS form; the hydration fix protects it too.
  - Choices for this film (`getListingFilterOptions(…, filmId)`): the
    cinemas showing it that day, and its formats.
  - A filter change keeps the date and starts at page 1; ordering, counts,
    freshness, the window, 15 per page and "every selected cinema" are
    unchanged. The film page's standalone chips are replaced by the filter
    bar's (cinema pages keep theirs).
- **Time of day in browser tests (2026-12-03):** with one date per film
  page (today by default), a test visiting a plain film page sees nothing
  late in the evening, once today's screenings have started. Such tests
  now use tomorrow; a cinema-page test's "Show all" is matched exactly (an
  empty state adds "Show all screenings"). `e2e/run-at.sh` runs the suite
  at a pinned time (the seed, the server, the test runner and the browser
  all read the same moved clock) to check early morning, late evening and
  the BST date boundary.
- **A menu opened before hydration (2026-12-03):** found by the same
  verification. The `<details>` opened natively, but React's state said
  closed: nothing under it was inert, and Escape didn't close it. Once
  hydrated, the filter bar now adopts it; the cinema search keeps text
  typed before hydration. Browser tests hold back the JavaScript to prove
  both (they fail without the fix).
- **Separate commits (2026-12-03):** the What's on hydration fix (with its
  deterministic test), the per-run reports of `e2e/ci-local.sh`, Stage 8
  itself (with the time-of-day test corrections and `e2e/run-at.sh`), and
  the fix for menus opened before hydration.

### Stage 9: Films list, paginated

- **48 films per page**: films with screenings in the seven-day window
  (Stage 6), with search and the next screening shown as now. Page links
  keep the search.
- **Accept:** the /films target is met; every film is reachable through the
  pages.
- **Done (2026-12-04):**
  - **48 films per page**, server-side: one query gives every matching
    film's summary and cinema count (the total and the order); the next
    screening is loaded for the page's films only
    (`getFilmsListPage`, `src/queries/films.ts`).
  - **Order:** title (en-GB, ignoring case, accents and a leading "The",
    "A" or "An", numbers in numeric order), then the full title, then film
    id (`rankFilmsList`). Identical titles keep a fixed order.
  - **Window:** screenings from now (today's started ones don't count) to
    London midnight after today + 6, in GMT and BST; stale venues hidden.
  - **Search:** title only, case-insensitive (not accent-insensitive:
    "Future enhancements"). Page links keep it; a new search and "Clear
    search" start at page 1.
  - **URLs:** `/films`, `/films?q=…`, `/films?page=N`, `/films?q=…&page=N`.
    Anything else redirects to the canonical URL (UTMs kept); a page past
    the last one redirects to page 1 of the same search. Searches and
    pages 2+ are `noindex, follow` (pre-launch review item in
    `docs/deployment-checklist.md`).
  - **Unchanged:** the cards (and their links to `/films/<slug>`, which
    default to today), the grid, the search form and the existing
    `Pagination` component. The empty state now says "next 7 days"
    (Stage 6 wording).
  - **Measured** (`before-stage9.json`, `after-stage9.json`; 165 films,
    4 pages): /films **703 KB → 218 KB (−69%), 33 KB → 14 KB gzip,
    3,981 → 1,217 elements, 43 → 28 ms**: target met. Page 2: 221 KB,
    1,227 elements; the last page (17 films): 107 KB. Every other page
    and the JavaScript (187 KB gzip) unchanged.
  - **Reachability:** 12,087 of 12,087 booking links (100%); a new check,
    `Films list: 4 pages; 164 of 164 films in the window linked (100%)`
    (films with a screening at least an hour ahead).
  - **Tests:** 465 unit (ranking, pages, URLs and redirects), 103 database
    (`src/queries/films.db.test.ts`: pages, order, search, the window in
    GMT and BST, started, stale and seed screenings, ties), 161 browser
    (`e2e/films-list.spec.ts`, with 30 Films list fixture films two days
    ahead), green at real time, pinned to 23:20 and 06:05 London, and on
    Linux (`e2e/ci-local.sh --retries=0`).

### Stage 10: Leaner markup (Done 2026-12-08)

- Move the long, repeated utility classes of showtime buttons and cards into
  a few component classes (Tailwind `@layer components`). The pixels stay
  identical (checked with screenshot diffs at four widths).
- Remove purely decorative wrappers, and keep Client Component props
  minimal.
- **Accept:** byte reduction measured with no visual difference; all
  targets met.
- **Done early, in Stage 7 (2026-12-02):** component classes and fewer
  wrappers for showtime buttons, badges, notes, showtime lists and cinema
  rows; verified pixel-identical at four widths (see Stage 7).
- **Outstanding:**
  - film cards and posters (20 per page; ~6 KB of classes on What's on);
  - the Cinema filter's checkbox rows (82 on What's on, ~10 KB);
  - date pills, chips, links and other one-off lists;
  - film page and Films list markup (with Stages 8 and 9);
  - a review of Client Component props (what's serialised into React's
    data).
- **Plan approved (2026-12-07), in two steps with a review after each.**
  Targets unchanged; the What's on exceptions are reassessed in Stage 11
  (user experience, compressed size and mobile performance first).
  - Review findings: React's copy of the page is ~60% of every page and
    stays; repeated class strings compress well, so savings are mostly
    uncompressed bytes. Client Component props are already lean (the
    filter options' fields are all used; "Show all cinemas" sends ~1.6 KB
    per page): no change. Not done: shorter `rel` values, cryptic class
    names, shorter screen-reader booking text, removing badge tooltips,
    fewer films or cinemas per page.
  - **Measured on the same data before and after:** a production build
    with every clock pinned to 4 Dec 2026 17:19 London (`e2e/clock.mjs`;
    the database is only read), so the comparison doesn't depend on fresh
    listings. `scripts/measure-pages.ts` now takes "now" from its own
    clock, not the database's, so a pinned run agrees with the server.
    The baseline (`before-stage10.json`) reproduces `after-stage9.json`
    exactly.
- **Step A done (2026-12-07):**
  - Component classes for film cards (`.film-card`, `.film-showing`),
    titles, film details and posters; the poster's gold rule is a
    `::before`, and film details lose a wrapper per part. Showtime list
    items lose their class (`.showtimes > li`) and bookable times their
    modifier (`a.showtime`).
  - **Pixels:** 62 screenshots (What's on busiest day, Films list, a
    film page, a cinema page, /cinemas, sold-out times on a film and a
    cinema page, at 320, 375, 768 and 1,280 px; hover on a showtime, a
    sold-out time, a title and a Films list card; keyboard focus on a
    showtime; an expanded "Show all cinemas" card; the mobile filter
    panel; What's on and the Films list without JavaScript). Each one is
    byte-identical to a "before" capture of the same view (two before and
    two after runs; single runs differ in up to 4 images by capture
    noise, as seen between the two before runs).
  - **Measured** (`before-stage10.json` → `after-stage10-a.json`):
    What's on busiest day 821 → **748 KB** (−9%), 49.6 → 47.2 KB gzip,
    3,971 → 3,931 elements; today 518 → 467 KB; Films list 218 → 157 KB
    (−28%), 1,217 → 1,121 elements; cinema page 285 → 225 KB (−21%);
    film page (busiest film-day) 243 → 230 KB. JavaScript unchanged (187
    KB gzip). Reachability 100% (12,087 booking links; 164 of 164 films).
- **Step B done (2026-12-08):**
  - Component classes for date pills (`.date-pill`), page links
    (`.page-link`), chips (`.chip`), the filters' checkbox rows
    (`.check-row`; a disabled row is muted through `:has(> :disabled)`)
    and cinema cards (`.venue-card`). The selected day and current page
    are gold through `aria-current`, as before.
  - **One date list** instead of two (one was hidden by CSS): the
    scrolling row's classes switch it to the desktop row from lg up
    (`lg:static lg:mx-0 lg:overflow-visible lg:px-0 lg:pb-0`). It must
    be `static` there, like the old desktop list: a positioned list is
    painted in a later phase, which shifted the pills' corner
    anti-aliasing by 2/255 at 1,280 px (found by the pixel comparison).
  - **New browser tests** (`dates.spec.ts`, "one date list at every
    size"): seven links in the page, one list, one selected day and one
    tab stop per day at 320, 768 and 1,280 px; the phone row scrolls,
    keeps the selected day in view after a change, and the page doesn't
    scroll sideways; the desktop row doesn't scroll and shows all seven;
    the same seven links without JavaScript. The WCAG 2.5.3 pill test
    now checks all seven pills (it used to skip the hidden copy).
  - **Pixels:** Step A's 62 views plus 96 new ones (date rows with the
    first, middle and last day selected, pill hover and keyboard focus,
    page links with hover, chips with hover on What's on, film and
    cinema pages, the Cinema menu with a hovered row and at the
    20-cinema limit, /cinemas card hover, no-JS pages) at 320, 375, 768
    and 1,280 px. Each of the 158 views is byte-identical to a "before"
    capture, with one caveat: in the capture sequence, the sold-out film
    page at 1,280 px came out with 121 corner pixels 2/255 darker. The
    same build gives both results for identical runs (0 and 121 pixels),
    so that's Chrome's rendering, not the CSS; loaded on its own, the
    page is identical to before. /films views must be captured in the
    first pinned minute: their "Next:" lines change as the clock runs.
  - **Measured** (`after-stage10-a.json` → `after-stage10-b.json`):
    What's on busiest day 748 → **728 KB**, 47.2 → 46.5 KB gzip, 3,931 →
    **3,894 elements**; today 467 → 447 KB; /cinemas 122 → **87 KB**
    (−28%); film page (default) 173 → 154 KB, busiest film-day 230 →
    211 KB, small film page 56 → 48 KB (37 fewer elements each); cinema
    page 225 → 219 KB; Films list 157 → 155 KB. JavaScript unchanged
    (187 KB gzip). Reachability 100% (12,087 booking links; 164 of 164
    films).
  - **CSS:** 41,256 → 46,200 bytes (7,892 → 8,243 gzip, +351 B; downloaded
    once and cached). Each component class carries its own declarations,
    where the utilities were shared.
- **Stage 10 done (2026-12-08).** From Stage 9 to now (pinned clock, same
  data): What's on busiest day 821 → 728 KB (−11%), 49.6 → 46.5 KB gzip,
  3,971 → 3,894 elements; Films list 218 → 155 KB (−29%); /cinemas 122
  → 87 KB; cinema page 285 → 219 KB; film page (busiest film-day) 243 →
  211 KB. Targets unchanged: the busiest What's on day is still over
  600 KB uncompressed (within the gzip and element goals); Stage 11
  reassesses it.

### Stage 11: Accessibility, responsive checks and docs

- axe (or the manual checklist), keyboard-only and no-JS passes, screenshots
  at 320, 375, 768 and 1280 px, the final measurement table, and updates to
  the README, component docs and known limitations.
- **Final performance review:** re-measure every target with the same
  method, and reassess the accepted exceptions from Stage 7 (What's on:
  823 KB uncompressed on the busiest day, 4,183 elements tomorrow), taking
  the outstanding Stage 10 work into account. Keep, fix or formally revise
  each one, with the user's approval. After Stage 10 (pinned measurement,
  4 Dec 2026 data): 728 KB uncompressed, 46.5 KB gzip and 3,894 elements
  on the busiest day; priorities: user experience, compressed size and
  mobile performance.

## Future enhancements (not scheduled)

Recorded for later; none of these is part of a stage.

- **Near me (location-based cinema order).** If a user chooses to share
  their location, each film card could show the **six nearest matching
  cinemas** instead of the six with the most screenings.
  - Opt-in only, with the browser's permission prompt; nothing is stored
    or sent anywhere else, and the page works the same without it.
  - **Explicitly selected cinemas are still all shown**, as in Stage 7.
  - Cinemas already have coordinates (`venues.latitude`, `longitude`).
  - **Not implemented in Stage 7**: no geolocation code until it's planned.
- **A calendar or "Coming soon"** for screenings beyond the seven-day
  window, if users ask for it (Stage 6 describes how a calendar would be
  added).
- **Accent-insensitive search** (recorded in Stage 9). Searches ignore
  case but not accents: "amelie" doesn't find "Amélie", on the Films list
  or on What's on. PostgreSQL needs the `unaccent` extension (a migration)
  and an accent-free form of the title to search, ideally indexed (e.g. a
  generated column, or an expression index with an immutable wrapper
  around `unaccent`). Sorting already ignores accents (in TypeScript).
  Could be combined with typo-tolerant search (`pg_trgm`,
  `docs/known-limitations.md`).

## Search engines

- Filtered, dated and paginated pages keep `robots: noindex, follow`. That
  includes the Films list's searches and pages 2 and later (Stage 9); only
  `/films` itself is indexable. Whether later pages should be indexable is
  a pre-launch review item (`docs/deployment-checklist.md`, section 2).
- `/films/<slug>` and `/cinemas/<slug>` stay canonical (a `rel=canonical`
  link on parameterised versions). The tags need absolute URLs, so they are
  added at deployment: a mandatory item of `docs/deployment-checklist.md`.
- Pagination uses real links, so everything stays crawlable without
  JavaScript.

## Decisions (2026-12-01)

- **Testing:** Playwright and axe approved as development dependencies.
  The targets and acceptance criteria above are approved.
- **Page sizes:**
  - What's on: 20 films per page, with up to 4 cinemas per card at first
    (**revised 2026-12-02: up to 6**, and all explicitly selected cinemas;
    see Stage 7);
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
  - ~~every future screening stays reachable, months ahead included~~
    **Revised 2026-12-02:** a rolling **seven-day browsing window** (today
    and the next six days) on every page; no calendar. Screenings further
    ahead stay stored and become browsable as the window moves (Stage 6).
