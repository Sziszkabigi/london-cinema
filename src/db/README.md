# db

The database schema (Drizzle ORM) and the database client.

- `client.ts`: `getDb()` returns the shared Drizzle instance (one connection
  pool per process). Scripts must call `closeDb()` when finished.
- `check.ts`: `pnpm db:check` connects and prints the server details.
- `schema.ts`: table definitions and naming conventions.
- `seed/`: `pnpm db:seed` fills the **local** database with fake data (real
  venues and films, invented screenings around today's date).
  - `data.ts`: the seed data.
  - `build.ts`: a pure function that expands it into screenings.
  - `safety.ts`: refuses any non-local database, and `NODE_ENV=production`.
  - `index.ts`: writes everything in one transaction. Refuses once real
    ingested data exists.
  - `clear.ts` / `clear-cli.ts`: `pnpm db:seed:clear` (dry run by default,
    `--confirm` to delete). Deletes only positively identified seed rows,
    keeps any that real data still refers to, and checks its own plan
    inside one transaction.
  - Re-runnable: venues and films are upserted by slug, and `seed` screenings
    are replaced. Rows from other sources are never touched.
  - Seed venues and films get `origin: "seed"`. Seed screenings are exempt
    from the 3-day staleness rule by their source (`src/domain/freshness.ts`).

**Migrations:** `0000_init` (all tables), `0001_add_venue_area` (`venues.area`,
a nullable area id, now a region id: see `src/domain/regions.ts`), and
`0002_ingestion_tracking_and_occasions` (ADR 0003): `venues.neighbourhood`,
`origin` on venues and films, the sync-level columns on `venue_sources`,
`screenings.occasions`, `ingest_runs.mode` and the `partial` status, and the
release unique index removed. Its `origin` backfill (a `row_origin` enum)
is hand-edited and guarded: it aborts if any ingest run, non-seed screening
or non-seed venue mapping exists. `0003_film_identity` (ADR 0003, decision
6): `films.identity_key` (unique), `films.kind` (`film` | `programme`) and
`films.component_tmdb_ids`; its backfill only runs when all films are seed. `0004_screening_runtime`: `screenings.runtime_minutes`, each venue's own
reported runtime (nullable).

**Tables:** `venues` (curated) ─< `venue_sources` (each source's venue id),
`venues` ─< `screenings` >─ `films`, and `ingest_runs` (a run log). Identity
rules, flag semantics and the sync policy are in
[ADR 0002](../../docs/decisions/0002-data-model-and-sync.md).

**Rules**

- This is the only place that defines tables and creates database connections.
- Generated SQL migrations live in the top-level `drizzle/` folder.
