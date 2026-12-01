# Plan: UI and performance with real data (a separate phase)

- **Status:** Requirements, not started. Not part of Step 4.
- **Why:** with real listings, pages list every upcoming screening. Measured
  on 2026-12-01 (production build, local database):

| Page                       | Showtimes | HTML   | Transferred (gzip) |
| -------------------------- | --------- | ------ | ------------------ |
| What's on, today (evening) | 611       | 1.9 MB | 107 KB             |
| What's on, tomorrow        | 2,005     | 5.2 MB | 241 KB             |
| /films                     | n/a       | 2.4 MB | 102 KB             |
| Avengers: Doomsday         | 7,620     | 16 MB  | 536 KB             |

All pages work (651 film and cinema pages checked, average 17 ms on the
server), but phones have to build very large pages.

## Requirements

### 1. Filters: order and layout

- Order everywhere, including the mobile filter panel: **Area → Cinema →
  Time → Format**. (Today: Cinema, Area, Format, Time.)
- Each filter has a clear "clear" control, plus "Clear filters" for all.

### 2. Multi-select Area filter

- Users can select **several London regions at once** (e.g. North and North
  West).
- URL: repeated parameters, `?area=north&area=north-west`. Unknown values are
  dropped and never throw (as now). The canonical order follows
  `REGION_IDS`.
- Works without JavaScript (a real GET form, e.g. checkboxes in the filter
  panel), keyboard-accessible, labelled for screen readers, and usable from
  320 px.
- Selected regions stay visible even when they have no screenings that day,
  as single selection does now.

### 3. Multi-select Cinema filter with search

- Users can select **several cinemas** (`?cinema=a&cinema=b`), from a
  **searchable dropdown** (type to filter by name or neighbourhood; 76
  cinemas are too many to scan).
- **Cinema options are filtered by the selected areas**: with North West
  selected, only North West cinemas are offered.
- Progressive enhancement: without JavaScript, a plain list of checkboxes
  grouped by region in a real GET form. With JavaScript, an accessible
  combobox (the WAI-ARIA combobox pattern: keyboard navigation, announced
  results, visible focus).
- A clear control for the selected cinemas; each selected cinema can be
  removed individually (e.g. as removable chips).

### 4. Selections survive navigation

- Selected areas, cinemas and the other filters are kept across **date
  changes, searches and other filter changes**: every generated link and
  form carries them.
- **Only compatible selections are kept.** If an area is deselected, the
  selected cinemas outside the remaining areas are dropped. A selected
  cinema with no screenings on the new date stays selected and is shown
  (with an empty state), so the user's intent isn't lost silently.
- "Clear filters" resets everything; removing one selection keeps the
  others.

### 5. Large lists and page size, without losing future screenings

- **Film pages:** show the next **7 days** by default, with date navigation
  to any later date that has screenings, plus "next screenings after this
  range" links. Nothing beyond 7 days is lost; it's one step away.
- **What's on:** per film, show the first few cinemas and showtimes with a
  "show all N" control that works without JavaScript (e.g. `<details>` or a
  link to the film's page for that date).
- **Films list:** paginate (e.g. 48 per page, `?page=2`), keeping search
  and filters, or group alphabetically. Every film stays reachable.
- Reduce payload: keep Server Components rendering plain HTML, send only the
  props Client Components need, and avoid duplicating long lists between the
  HTML and the React payload.
- **Targets (to confirm):** under 500 KB of HTML and about 1,500 DOM nodes
  per page on first load; no regression in accessibility or in no-JS use.

### 6. Date navigation and pagination

- The date selector covers the whole published range (up to a year ahead),
  not just the next days: a calendar or month picker, with dates that have
  no screenings shown as disabled.
- Pagination and date links are real links (crawlable, shareable, work
  without JavaScript), with `rel="next"`/`prev` and correct `robots`
  rules for filtered pages (`noindex, follow`, as now).

### Verification for that phase

- Measure page weight and DOM size before and after on the same data.
- Repeat the full-site sweep (every film and cinema URL returns 200).
- Keyboard and screen-reader checks; layouts from 320 px.
