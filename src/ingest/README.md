# ingest

The data pipeline that keeps listings up to date. It runs as a standalone
script on a schedule (`pnpm ingest`), never inside the website.

```
check for new data → retrieve → validate (Zod) → transform → enrich (TMDB) → load
```

**Layout**

- `sync-plan.ts`: pure rules for a run (ADR 0003): which venues to process
  or retry, sync levels (attempted, processed, complete), when deletions are
  allowed, and the run status with its 25% thresholds. Fully unit-tested.
- `sources/clusterflick/`:
  - `client.ts`: network calls only (latest tag, index, venue files):
    polite User-Agent, 30 s timeout, 3 retries with backoff, clusterflick.com
    only, truncation detection. Tested with a fake `fetch`.
  - `schema.ts`: Zod schemas, validating venue files record by record and
    stripping everything TMDB-derived except the id (the licence boundary).
  - `transform.ts`: pure; a validated venue file → screenings: identity
    (`<venue>/<showingId>/<time>/<variant>`), merging of equivalent copies,
    film/programme references, and data hygiene (ADR 0003, decisions 5, 6, 9).
  - `fixtures/`: licence-safe samples of real data (see its README), built
    by `scripts/build-clusterflick-fixtures.ts`.
- `film-identity.ts`: pure; collects film candidates across venues and
  plans which films to create, update or adopt, and their slugs.
- `guards.ts`: the advisory lock (one ingest at a time) and the seed-data
  check (ingest refuses while any seed row exists).
- `load.ts`: database writes only: venue and mapping upserts, applying a
  film plan, and each venue's sync in one transaction (upsert, 50% guard,
  deletions only on a complete sync, sync state).
- `run.ts`: `runIngest()`, one whole run (lock → seed check → release and
  index → plan → download 4 at a time → transform → films → venues →
  status). `runIngestUnlocked()` runs inside a caller's transaction.
- `cli.ts`: `pnpm ingest [--dry-run [--simulate-seed-clear]] [--force |
--venue <slug>]`. A dry run does everything inside one transaction
  (optionally clearing seed data first), prints the result, checks
  idempotency by running again (normal, then forced), and rolls back.
- `report.ts`: the read-only summary printed after a run: venues by region,
  films by identity type, screenings, incomplete and stale venues, possible
  duplicates and remaining seed rows.
- Tests: `*.test.ts` are pure (`pnpm test`); `run.db.test.ts` runs whole
  ingests against the test database with a fake client (`pnpm test:db`).

**Planned**

- A shared `ListingsSource` interface for sources.
- `enrich/`: film details from TMDB.
- `load.ts`: writes to the database.
- `run.ts` and `cli.ts`: run the pipeline.

**Rules**

- The website (`src/app`) must never import from `ingest`.
- Network access happens only in source clients and enrichers. Transforms are
  pure.

**Sync rules** (full detail and reasons in
[ADR 0002](../../docs/decisions/0002-data-model-and-sync.md))

- Venues come from `src/config/venues.ts`. Sources map to them through
  `venue_sources`, and never create venues themselves.
- Each venue has **one authoritative listings source** at a time.
- Each venue is synced in one transaction: upsert screenings on
  `(source, source_ref)` and set `last_seen_at`. Then delete screenings
  **within the incoming date range** (run start → latest incoming
  `starts_at`) that are unseen in this run or belong to another source (e.g.
  after switching a venue's source).
- Never delete past screenings or ones beyond the incoming range. A separate
  cleanup removes old past screenings.
- Safety guard: if a venue's incoming data is empty or suspiciously small,
  skip deletions and record a warning on `ingest_runs`.
- Deletions only on a **complete** sync, the only kind that refreshes a
  venue's freshness ([ADR 0003](../../docs/decisions/0003-clusterflick-ingestion.md),
  decisions 7 and 8).
- Flags (`sold_out`, accessibility): `true` = reported by the source,
  `false` = not indicated.
