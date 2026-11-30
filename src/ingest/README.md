# ingest

The data pipeline that keeps listings up to date. It runs as a standalone
script on a schedule (`pnpm ingest`), never inside the website.

```
check for new data → retrieve → validate (Zod) → transform → enrich (TMDB) → load
```

**Planned layout**

- `sources/`: one folder per data source behind a shared `ListingsSource`
  interface. The first is `clusterflick/`.
  - `client.ts`: network calls only.
  - `schema.ts`: Zod schema of the source's format.
  - `transform.ts`: a pure function from the source's format to `domain` types,
    tested against saved real responses in `fixtures/`.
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
- Flags (`sold_out`, accessibility): `true` = reported by the source,
  `false` = not indicated.
