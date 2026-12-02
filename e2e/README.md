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
  only 7 cinemas). Other tests use tomorrow and the seed's Central cinemas,
  so they never see the fixture in results or filter lists. Your app database
  (with real cinema data) and your `pnpm dev` server are never touched.
- **Server:** a production build on port 3100 (`playwright.config.ts`),
  started and stopped by Playwright.
- **Browser:** locally your installed Google Chrome (no download); in CI,
  Playwright's Chromium.
- **Dates:** tests use tomorrow (London time), which always has seed
  screenings.

Specs:

- `pages.spec.ts`: each page renders; real 404s; booking links; WCAG 2.5.3
  (booking links' and date pills' names start with their visible text).
- `filters.spec.ts`: filters with JavaScript and without (content,
  navigation, booking links, the filter form, search, the mobile panel),
  the 20-cinema limit, all seven areas, canonical redirects and UTM
  parameters.
- `keyboard-and-layout.spec.ts`: visible focus, navigation, no horizontal
  overflow at 320/375/768/1280 px.
- `accessibility.spec.ts`: axe (WCAG 2.0–2.2 A/AA): no serious or critical
  violations. `KNOWN_A11Y_ISSUES` in `helpers.ts` is empty; any entry must
  name the issue and the stage that fixes it.

Reports: `test-results/` and `playwright-report/` (git-ignored).
