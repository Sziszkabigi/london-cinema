# config

App configuration.

- `env.ts`: validates environment variables with Zod, so a missing or invalid
  variable fails immediately with a clear message (never showing the value).
  Use `getServerEnv()` instead of reading `process.env` directly. Add new
  variables to its schema and to `.env.example`.
- `venues.ts`: **the curated list of venues we ingest** (ADR 0003): slug,
  name, chain, region, neighbourhood, each source's venue id, and the
  authoritative listings source.
  - Drafted by `scripts/generate-venue-config.ts`, which verifies every venue
    is in Greater London via postcodes.io. Maintained by hand from then on;
    re-running the generator overwrites manual edits.
  - **Never change a slug once it's live** (slugs are URLs).
  - `venues.test.ts` checks counts, unique slugs and ids, chain prefixes,
    regions and source mappings.
- `venue-config.ts`: the `VenueConfig` type.
