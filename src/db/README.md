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
  - `index.ts`: writes everything in one transaction.
  - Re-runnable: venues and films are upserted by slug, and `seed` screenings
    are replaced. Rows from other sources are never touched.

**Migrations:** `0000_init` (all tables), `0001_add_venue_area` (`venues.area`,
a nullable area id; see `src/domain/areas.ts`).

**Tables:** `venues` (curated) ─< `venue_sources` (each source's venue id),
`venues` ─< `screenings` >─ `films`, and `ingest_runs` (a run log). Identity
rules, flag semantics and the sync policy are in
[ADR 0002](../../docs/decisions/0002-data-model-and-sync.md).

**Rules**

- This is the only place that defines tables and creates database connections.
- Generated SQL migrations live in the top-level `drizzle/` folder.
