@AGENTS.md

# London Cinema: notes for Claude Code

A web app for discovering films and screenings across London. It's a portfolio
and learning project, so clear structure and explanations matter more than
speed.

## How we work

- **Explain before implementing.** Propose the approach, say what each command
  and dependency does, and wait for agreement before larger changes.
- **Work in small, reviewable steps**, and stop at the end of each one so the
  user can review.
- **Never commit, push or create branches.** The user does all git work in
  GitHub Desktop.
- **Never change global settings or install global packages** (npm config,
  nvm default, Homebrew, `~/.npmrc`) without asking first.
- Only free services.

## Environment

- Node **22.22.2** (see `.nvmrc`) via nvm. `nvm use` doesn't work on this
  machine (Homebrew npm prefix conflict), and the default Node must stay 18. Add
  Node 22 to the PATH for each command only:
  `export PATH="$HOME/.nvm/versions/node/v22.22.2/bin:$PATH"`
- Package manager: **pnpm** (never npm or yarn).
- `pnpm-workspace.yaml` sets `minimumReleaseAge` (7 days). If an install fails
  with `ERR_PNPM_NO_MATURE_MATCHING_VERSION`, choose an older version or loosen
  the version range. Don't add exclusions without asking.

## Commands

```bash
pnpm dev          # local dev server, http://localhost:3000
pnpm check        # lint + typecheck + format:check + test (run before handing over)
pnpm test         # Vitest, single run (pure tests, no database)
pnpm test:e2e     # browser tests (Playwright + axe) on an isolated, freshly seeded <db>_e2e and a build on :3100
bash e2e/ci-local.sh [args] # the same browser tests as GitHub CI, in Docker (Linux, Playwright's Chromium, throwaway DB); optional
pnpm test:db      # database integration tests on <db>_test (needs pnpm db:up; never touches the app DB)
pnpm format       # Prettier, write
pnpm build        # production build
pnpm db:up        # start local PostgreSQL 18 (Docker, 127.0.0.1:5433), waits until healthy
pnpm db:down      # stop it (data kept in the `london-cinema_db-data` volume)
pnpm db:check     # connect using the app's config and print server details
pnpm db:generate  # write a SQL migration from changes in src/db/schema.ts (no DB access)
pnpm db:migrate   # apply pending migrations; ask the user before running
pnpm db:studio    # browse the database in a local web UI (server bound to 127.0.0.1:4983 on purpose)
pnpm measure      # page weight, DOM size, timing vs targets (needs `pnpm build && pnpm start -p 3001`); --json, --compare, --reachability
pnpm db:seed      # fake data into the LOCAL database only (refuses non-local hosts, NODE_ENV=production, and once real data exists)
pnpm db:seed:clear # show which seed rows would be deleted; --confirm deletes them (ask the user first)
pnpm ingest       # import from Clusterflick; --dry-run [--simulate-seed-clear] rolls back; --force; --venue <slug>; --no-cache; --no-cleanup (ask before a real run)
                  # --venue <slug> --accept-shrink --dry-run, then --release <tag> --expect-deletions <n> (ADR 0003 decision 14; ask first)
```

- The local database runs in Docker as Compose project `london-cinema`. The user
  also has other projects' containers (e.g. `mu2-*`). Never touch those, and
  never run destructive Docker commands (`down -v`, `volume rm`, `system prune`)
  without asking.
- Schema changes always go through migrations: edit `src/db/schema.ts`, run
  `pnpm db:generate`, let the user review the SQL in `drizzle/`, then migrate.
  Never use `drizzle-kit push`, and never edit a migration that has already
  been applied.
- The user often has their own `pnpm dev` running on port 3000. Never stop
  it. Test against `http://localhost:3000`, not `127.0.0.1`: Next.js dev
  treats another host name as a different origin and blocks its client
  JavaScript, so pages don't hydrate.
- There's no `psql` on the host. Use
  `docker compose exec db psql -U london_cinema -d london_cinema`.

## Architecture

See `README.md` and `docs/decisions/`. Key rules:

- Ingestion (`src/ingest`) is a separate script. The website (`src/app`) only
  reads from the database and **never imports from `src/ingest`**.
- `src/domain` is pure and framework-free, and imports nothing else from `src/`.
- Data sources implement a shared `ListingsSource` interface. Transforms are
  pure functions tested against saved fixtures.
- Validate all external data with Zod at the boundary. That includes URL
  parameters: drop invalid values, never throw.
- Query modules in `src/queries` start with `import "server-only"` and take
  `now` as a parameter. See `src/queries/README.md`.
- Every page that reads the database must render per request: either it reads
  `searchParams`, or it calls `await connection()` (from `next/server`) first.
  - Otherwise Next.js prerenders it during `next build`, which needs a
    database at build time and freezes the data.
  - Caching is decided at deployment.
- Loading states and JavaScript:
  - Pages are rendered completely before they're sent: **no `<Suspense>`
    streaming around main content and no `loading.tsx`.** Streamed content
    arrives hidden and needs a script to appear, so without JavaScript the
    page would show skeletons only (found by the browser tests in Stage 1b).
    `loading.tsx` would also fix the status at 200, so `notFound()` would no
    longer return a real 404.
  - Everything must work without JavaScript (`pnpm test:e2e` checks it):
    real links and GET forms; JavaScript only enhances.
  - In `[slug]` pages, look up the item and call `notFound()` before
    returning any JSX.
- Errors: `src/app/error.tsx` (uses `retry()`) and `global-error.tsx`. Never
  show raw error messages to users.
- Accessibility rules:
  - Never remove focus outlines (`outline-none`): the global gold
    `:focus-visible` outline must show everywhere.
  - Decorative duplicate links get `tabIndex={-1}` and `aria-hidden`.
  - Use `sr-only` text rather than `aria-label` on non-interactive elements.
  - Headings go h1 → h2 → h3.
- SEO: pages with search or filter parameters set
  `robots: { index: false, follow: true }`.
- Dynamic routes:
  - Validate params (e.g. `isSlug`) before querying, and call `notFound()`
    for unknown items, which gives a real 404 status.
  - Use the generated `PageProps<"/route/[param]">` types. `pnpm typecheck`
    runs `next typegen` first, so they exist even on a fresh checkout.
- Store times in UTC (`timestamptz`) and display them in `Europe/London`.
- Ingestion must follow `docs/decisions/0003-clusterflick-ingestion.md`:
  - only configured venues (`src/config/venues.ts`)
  - venue identity in `source_ref`
  - per-venue sync levels (attempted, processed, complete) and retries
    (`src/ingest/sync-plan.ts`)
  - no deletions unless the venue's sync is complete
  - public screening queries hide venues whose last complete sync is over
    3 days old (`src/domain/freshness.ts`). Hide, never delete. Only the
    development seed (source exactly `seed`) is exempt.
  - TMDB fields never stored except the TMDB id
  - seed and ingested data never mixed (`origin` / `source` = `seed`), and
    seed cleanup deletes only positively identified seed rows
  - cleanup after runs: past screenings after 7 days; ingested films with no
    screenings and unseen for 90 days; venues never (decision 13)
  - ingest refuses while migrations are pending; scheduled imports
    (`.github/workflows/ingest.yml`) stay disabled until deployment
  - Drizzle: correlated subqueries only in WHERE clauses (in a select
    list, column names aren't qualified)
- Data model and ingestion must follow `docs/decisions/0002-data-model-and-sync.md`:
  - curated venues mapped through `venue_sources`
  - one authoritative source per venue
  - range-limited deletion, with a safety guard
  - flags: `true` = reported, `false` = not indicated
  - planned TMDB fields and ticket prices (later migrations)
- Read the relevant `src/<module>/README.md` before working in a module.
- UI design: a dark, elegant, minimal cinema look.
  - Colours: background #101114, surface #1C1E24, text #F5F3EF and #9CA3AF,
    gold #E5B65C, all used through tokens in `src/app/globals.css`.
  - Fonts: Playfair Display for headings (`font-display`), Inter for
    everything else.
  - No heavy gradients or shadows.
  - Must work on mobile (from 320px), tablet and desktop.
  - See `src/components/README.md`.
- UI behaviour:
  - Filters and dates live in the URL (`searchParams`).
  - Booking links open in a new tab, announced to screen readers.
  - Today's screenings that have already started are hidden.
  - Dates: a seven-day browsing window (today + 6, London time) on every
    page (`src/domain/date-range.ts`); no calendar. Screenings beyond it
    stay stored but aren't offered.
  - Screen names/numbers are never shown (stored internally, optional, and
    never part of a screening's identity; ADR 0003).

## Data sources

- Primary source: Clusterflick's datasets (CC BY 4.0). See
  `docs/decisions/0001-data-source.md`. Keep the attribution, and don't use its
  `themoviedb` fields (not covered by its licence). Use our own TMDB key.
- **Never build workarounds for bot protection** (stealth browsers, challenge
  solving). If a site blocks plain requests, it isn't a source for us.
- Record significant decisions as a new ADR in `docs/decisions/`.
