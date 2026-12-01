# Plan: ingestion operations (Step 4f)

- **Status:** Approved 2026-12-01 with refinements, and implemented except
  where marked. **Scheduled imports are prepared but disabled** until
  deployment. Migration `0005` hasn't been applied to the local database
  yet.
- **Related:** [ADR 0002](../decisions/0002-data-model-and-sync.md),
  [ADR 0003](../decisions/0003-clusterflick-ingestion.md)

## Current numbers (local database, 2026-12-01 18:25, after the first import)

| Measure                    | Value                                    |
| -------------------------- | ---------------------------------------- |
| Database size              | 43 MB (screenings table 34 MB)           |
| Screenings                 | 33,946                                   |
| Date range (London time)   | 2026-12-01 18:15 → 2027-12-08 10:00      |
| Rest of today              | 604                                      |
| Next 7 days                | 13,938 (about 2,000 a day)               |
| Next 30 days               | 31,890 (94% of all)                      |
| Beyond 30 / beyond 90 days | 2,041 / 381                              |
| Films / venues             | 575 / 76                                 |
| Import time                | 9.3 s (first run); 0.3 s (nothing to do) |

About 2,000 screenings start each day and become past.

## 1. Download cache (Done)

`.cache/ingest/<release tag>/<venue id>.json`, git-ignored
(`src/ingest/cache.ts`). It saves downloads when a release is processed
again (`--force`, retries, a dry run followed by the real run, developing
transforms).

- Keyed by release tag; never used for another release.
- Only complete, valid JSON is written, atomically (temporary file, then
  rename). An unreadable cached file is ignored and downloaded again.
- The newest 3 release folders are kept (about 11 MB each).
- `pnpm ingest --no-cache` always downloads.
- In GitHub Actions the cache starts empty each run, which is fine.

## 2. Cleanup (Done; decided: 7 days, 90 days, venues kept)

Two separate rules, both run at the end of an ingest, inside its lock and
its run record.

### 2a. Past screenings

- **Rule:** delete screenings that **started more than 7 days ago**.
- **Why 7 days:** no page shows past screenings; a week of history helps
  with debugging. Steady state is about 14,000 past rows (≈15 MB) instead of
  growing forever. Longer retention is a one-line constant (30 days ≈ 60,000
  rows ≈ 60 MB; Neon's free tier has 0.5 GB).
- It can't touch future screenings, so it's independent of the sync rules.

### 2b. Films without screenings for 30 days (ADR 0003, decision 6)

- **Evidence needed:** when a film was last seen. `updated_at` is
  unreliable (TMDB enrichment in Phase 5 will update it too), so add
  **`films.last_seen_at`**, set on every run for every film the source still
  reports. This is an additive migration (`0005`), backfilled with the
  import time.
- **Rule:** delete a film only if **all** of these hold:
  1. `origin = 'ingest'` (never seed);
  2. it has **no screenings at all**, past or future (the RESTRICT foreign
     key enforces this too);
  3. `last_seen_at` is more than **30 days** ago.
- **Consequence:** its URL becomes a 404. A redirects table is future work.
- **Alternative:** keep films forever (≈600 new rows a month; their pages
  would say "no upcoming screenings"). That keeps every URL alive, but at the
  cost of slowly growing tables.

### Safeguards

1. Only after a run that ends `succeeded` or `partial`; never after
   `failed`, an abort, a refusal, or when the lock is held elsewhere.
2. **Clock check:** skipped if `now` is earlier than the last finished
   run's time (a clock going backwards could make future screenings look
   past).
3. **Caps per run:** at most 20,000 screenings and 1,000 films. More means
   something is wrong (clock, bug), so cleanup is skipped with a warning
   instead.
4. One transaction, with the counts recorded in `ingest_runs.stats.cleanup`.
5. Visible first: `pnpm ingest --dry-run` reports what cleanup would delete.
6. Tests on the test database: future screenings never deleted; films with
   any screening, recently seen films and seed rows never deleted; caps and
   the clock check skip cleanup.

**Decided (2026-12-01):**

- past screenings are kept 7 days;
- ingested films are deleted only with no screenings left **and 90 days**
  unseen (not 30);
- venues are never deleted.

See ADR 0003, decision 13, including the URL and SEO implications.

## 3. `--accept-shrink` (Done; ADR 0003, decision 14)

**Problem:** if a cinema really cuts its programme by more than half, the 50%
guard trips on every release, the venue never syncs completely, and after
3 days its listings are hidden (stale).

**Proposed:** a deliberate, single-venue, logged override:

```
pnpm ingest --venue <slug> --accept-shrink --dry-run   # preview
pnpm ingest --venue <slug> --accept-shrink --expect-deletions <n>
```

- Only with `--venue`: never for all venues at once.
- Only overrides the **50% guard**. The other completeness rules still
  apply: the file is complete, non-empty, and every record valid.
- Refused unless the venue's last attempt for the **current release**
  tripped the guard (so it can't be used "just in case").
- **Tied to the venue and the release reviewed:** `--release` must equal
  the current release, and `--expect-deletions` must equal the actual
  count. Otherwise the venue's transaction is rolled back and nothing
  changes.
- Recorded in `ingest_runs.stats` (venue, stored and incoming counts,
  deletions) and in the venue's `last_error` history.
- **Not automatic.** An automatic version ("accept after N releases over
  24 h") would also accept a persistently broken upstream file, so a person
  decides. The scheduled run reports guard trips as warnings.

## 4. Scheduled ingestion (prepared, disabled until deployment)

The schedule needs a production database (Neon), which arrives with
deployment. Until then imports stay manual and local.

**Workflow** `.github/workflows/ingest.yml` (created; it does nothing until
both the repository variable `SCHEDULED_INGEST=enabled` and a `production`
environment with the `DATABASE_URL` secret exist):

- **Triggers:** `schedule` four times a day (e.g. 01:15, 07:45, 13:15, 19:15
  UTC; Clusterflick published at 07:35 UTC on 2026-12-01), plus
  `workflow_dispatch` with `dry_run`, `force` and `venue` inputs for manual
  runs.
- `concurrency: { group: ingest, cancel-in-progress: false }`, together with
  the database advisory lock: never two runs at once, and a run is never
  killed halfway.
- `timeout-minutes: 20`, `permissions: contents: read`.
- A GitHub **environment** `production` holding the `DATABASE_URL` secret.
  Manual runs with `force` can require approval.
- **Never runs migrations.** Migrations are applied deliberately at
  deployment, and `pnpm ingest` refuses to run while any are pending
  (`src/db/migration-status.ts`, done).
- Manual runs default to a dry run. Inputs are passed as environment
  variables (never interpolated into the script), and the venue is
  validated as a slug.
- **Reporting:** the run summary goes to the job summary. A `failed` run
  fails the job, and GitHub emails the owner. `partial` and guard trips
  appear as warnings. Users are protected anyway by the 3-day staleness rule.
- **Cost:** free for public repositories (about 1 minute per run). About
  15 MB per release from Clusterflick (Cloudflare-cached), only when a new
  release exists.
- **Caveat:** GitHub disables scheduled workflows after 60 days without
  repository activity; the owner gets an email and can re-enable them.

## 5. CI (Done)

Not yet verified on GitHub: the first run happens on the next push.

`.github/workflows/ci.yml`, on every push and pull request:

- lint, type check, format check, unit tests (`pnpm check`) and a production
  build;
- database integration tests (`pnpm test:db`) against a throwaway
  PostgreSQL 18 service container;
- read-only permissions, no secrets.

Actions are pinned to major versions (`actions/checkout@v4`). Pinning to
commit SHAs is stricter (supply-chain safety) and can be added with
Dependabot updates.
