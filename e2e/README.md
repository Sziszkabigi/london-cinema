# e2e

Browser tests with Playwright and axe: `pnpm test:e2e`.

- **Isolated database:** `<app database>_e2e` (e.g. `london_cinema_e2e`) on
  the local Docker server. `global-setup.ts` creates and migrates it,
  **refuses to reset it if it holds any real (ingested) data**, empties it,
  and fills it with the deterministic development seed. Your app database
  (with real cinema data) and your `pnpm dev` server are never touched.
- **Server:** a production build on port 3100 (`playwright.config.ts`),
  started and stopped by Playwright.
- **Browser:** locally your installed Google Chrome (no download); in CI,
  Playwright's Chromium.
- **Dates:** tests use tomorrow (London time), which always has seed
  screenings.

Specs:

- `pages.spec.ts`: each page renders; real 404s; booking links.
- `filters.spec.ts`: filters with JavaScript and without (known no-JS
  issues are marked `test.fail`, so they report when fixed).
- `keyboard-and-layout.spec.ts`: visible focus, navigation, no horizontal
  overflow at 320/375/768/1280 px.
- `accessibility.spec.ts`: axe (WCAG 2.0–2.2 A/AA), with no serious or
  critical violations except the documented `KNOWN_A11Y_ISSUES` in
  `helpers.ts`.

Reports: `test-results/` and `playwright-report/` (git-ignored).
