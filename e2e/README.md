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
  on the fixture day so What's on has a second page (Stage 7). Other tests use tomorrow and the seed's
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

Specs:

- `pages.spec.ts`: each page renders; real 404s; booking links; WCAG 2.5.3
  (booking links' and date pills' names start with their visible text).
- `filters.spec.ts`: filters with JavaScript and without (content,
  navigation, booking links, the filter form, search, the mobile panel),
  the 20-cinema limit, all seven areas, canonical redirects and UTM
  parameters.
- `keyboard-and-layout.spec.ts`: visible focus, navigation, no horizontal
  overflow at 320/375/768/1280 px.
- `whats-on-pages.spec.ts`: What's on, paginated (Stage 7): 20 per page,
  order and tie-breakers, stable pages, filters kept, out-of-range pages,
  six cinemas per card, "Show all cinemas" in place (focus, announcement,
  keyboard) and as a link without JavaScript, selected cinemas all shown,
  mobile, axe.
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
