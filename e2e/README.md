# e2e

Browser tests with Playwright and axe: `pnpm test:e2e`.

- **Isolated database:** `<app database>_e2e` (e.g. `london_cinema_e2e`) on
  the local Docker server. `prepare-database.ts` (the first step of the web
  server's command, so it always runs before the server starts) creates and
  migrates it,
  **refuses to reset it if it holds any real (ingested) data**, empties it,
  fills it with the deterministic development seed, then adds the extra
  test-only data in `fixtures.ts`: 21 test cinemas in South West with one
  screening each, three days ahead, for the 20-cinema limit (the seed has
  only 7 cinemas), plus one screening 300 days ahead, which is outside the seven-day browsing
  window and must never be offered (Stage 6), and 18 one-screening films
  on the fixture day so What's on has a second page (Stage 7), and 30
  one-screening films two days ahead at the last test cinema so the Films
  list always has a second page (Stage 9). Other tests use tomorrow and the seed's
  Central cinemas, so they never see the fixture in results or filter
  lists. Your app database
  (with real cinema data) and your `pnpm dev` server are never touched.
- **Server:** a production build on port 3100 (`playwright.config.ts`),
  started and stopped by Playwright.
- **Browser:** locally your installed Google Chrome (no download); in CI,
  Playwright's Chromium.
- **Dates:** tests use tomorrow (London time), which always has seed
  screenings. **Rely only on daily seed screenings** (entries without
  `weekdays` in `src/db/seed/data.ts`) or on `fixtures.ts`: "tomorrow" is a
  different weekday on every run, so a weekday-only screening makes a test
  pass on some days and fail on others (CI #11 ran on a Thursday, so
  "tomorrow" was a Friday, and The Godfather at BFI Southbank is only on
  Tuesdays and Thursdays). `src/db/seed/e2e-assumptions.test.ts` checks, on
  any day, that the seed screenings the tests rely on are daily.
- **Time of day:** today's screenings that have started are hidden, so a
  test that visits _today_ sees different results in the morning and late
  in the evening. Give film, cinema and What's on pages a date (tomorrow
  or a fixture day) unless the test is about today itself.
- **Imports:** specs import `test` and `expect` from `./test`, not from
  `@playwright/test`, so a pinned-clock run also moves the browser's clock.

Specs:

- `pages.spec.ts`: each page renders; real 404s; booking links; WCAG 2.5.3
  (booking links' and date pills' names start with their visible text).
- `filters.spec.ts`: filters with JavaScript and without (content,
  navigation, booking links, the filter form, search, the mobile panel),
  the 20-cinema limit, all seven areas, canonical redirects and UTM
  parameters.
- `keyboard-and-layout.spec.ts`: visible focus, navigation, no horizontal
  overflow at 320/375/768/1280 px.
- `film-pages.spec.ts`: film pages, one date at a time (Stage 8): today by
  default, empty dates with the next date in the window (no jump), cinema
  order, 15 per page, filters kept and pages reset, selected cinemas all
  shown, out-of-range pages, mobile, no JavaScript, axe.
- `whats-on-pages.spec.ts`: What's on, paginated (Stage 7): 20 per page,
  order and tie-breakers, stable pages, filters kept, out-of-range pages,
  six cinemas per card, "Show all cinemas" in place (focus, announcement,
  keyboard) and as a link without JavaScript, selected cinemas all shown,
  mobile, axe.
- `films-list.spec.ts`: the Films list, 48 per page (Stage 9): every film
  exactly once across the pages in title order, a search with its own
  pages, identical titles in a fixed order, new searches and Clear search,
  title-only search and its empty state, canonical URLs and redirects
  (UTMs kept), `robots`, no JavaScript, keyboard, no overflow at four
  widths, axe. Totals for the unfiltered list are read from the page (they
  depend on the weekday and time), never assumed.
- `dates.spec.ts`: the seven-day browsing window (Stage 6): today by
  default, exactly seven days, filters kept, boundaries (today + 6 yes,
  today + 7 no), empty days suggesting only dates in the window, a stored
  screening 300 days ahead that must never appear; film pages, films list,
  desktop, mobile, keyboard and without JavaScript.
- `navigation.spec.ts`: selections survive navigation (Stage 5): date,
  search, film and cinema links, chips, empty states, back/forward,
  canonical and old URLs; desktop, mobile and without JavaScript.
- `accessibility.spec.ts`: axe (WCAG 2.0–2.2 A/AA): no serious or critical
  violations. `KNOWN_A11Y_ISSUES` in `helpers.ts` is empty; any entry must
  name the issue and the stage that fixes it.

Reports: `test-results/` and `playwright-report/` (git-ignored).

## Running at another time (optional)

`e2e/run-at.sh` runs the same suite as if it were another time, to check
that no test depends on the time of day, the weekday or the London/UTC date
boundary:

```bash
bash e2e/run-at.sh 2026-12-05T00:10:00Z   # just after midnight (GMT)
bash e2e/run-at.sh 2026-12-07T23:20:00Z   # late evening: today's screenings are over
bash e2e/run-at.sh 2027-07-04T23:10:00Z   # 00:10 BST: London is already on the next day
```

- Every process of the run reads the same moved clock, which keeps running
  from the given time (`e2e/clock.mjs`): the database preparation (seed and
  fixtures, so they're relative to that day), the Next.js build and
  server, the test runner and the browser (`e2e/test.ts`).
- The app and the seed read the time only through JavaScript's `Date`,
  never from the database, so nothing is left on the real clock.
- Your app database, your `pnpm dev` server and the system clock are
  untouched. Normal runs and CI don't load the clock.
- Choose a time at least 10 minutes before midnight, or the run itself
  crosses into the next day.

## Reproducing CI locally (optional, needs Docker)

Some failures only happen in CI, e.g. when Linux renders text at different
widths than macOS. `e2e/ci-local.sh` runs the browser tests the way the CI
`e2e` job does, in Docker:

```bash
bash e2e/ci-local.sh                                  # the whole suite
bash e2e/ci-local.sh e2e/accessibility.spec.ts --repeat-each=5
CI_LOCAL_PLATFORM=linux/amd64 bash e2e/ci-local.sh    # emulate CI's x64 runners (slow)
```

- **Same versions as CI,** read from the files CI uses: Node from
  `.nvmrc`, pnpm from `packageManager`, Playwright's official Ubuntu 24.04
  image for the exact `@playwright/test` version (its own Chromium, not
  Google Chrome), and the PostgreSQL image of the `e2e` job in
  `.github/workflows/ci.yml`. `CI=true`, so 1 retry and 2 workers.
- **Isolated:** a throwaway PostgreSQL container with no published port and
  a random password; the tests reach it as `localhost:5432` inside a shared
  container network, so the development database (127.0.0.1:5433 on the
  host) is out of reach, and the usual `<db>_e2e` guard applies.
- **Read-only for the repository:** it tests a copy of the working tree
  (tracked and untracked files that aren't git-ignored, so never `.env`
  files) in a temporary directory, with its own Linux `node_modules`.
- **Cleans up** both containers and the copy on exit, including when tests
  fail or on Ctrl-C.
- **Keeps each run's report:** the HTML report, with traces of failures,
  goes to its own directory, `playwright-report/ci-local/<UTC time>-<run
id>/`, so a later run never overwrites an earlier failure. The latest 10
  runs are kept, failed or not; older run directories are removed
  (`playwright-report/` is git-ignored). Open one with `pnpm exec
playwright show-report playwright-report/ci-local/<run>`.
- **First run** downloads the Playwright image (about 2 GB) and Node; later
  runs reuse the image.
- **Only for reproducing CI:** normal development and `pnpm test:e2e` never
  need Docker.
