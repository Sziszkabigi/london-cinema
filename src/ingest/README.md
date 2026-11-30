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
