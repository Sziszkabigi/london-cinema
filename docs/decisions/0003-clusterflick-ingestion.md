# 3. Ingesting listings from Clusterflick

- **Status:** Accepted
- **Date:** 2026-11-30 (revised 2026-12-01 after review: BFI IMAX, North
  West region, sync levels, staleness, seed separation)
- **Related:** [0001: data source](0001-data-source.md),
  [0002: data model and sync](0002-data-model-and-sync.md)

## Context

Phase 4 replaces the local seed data with real listings from Clusterflick's
open datasets. Facts checked against the live service on 2026-11-30:

- `https://clusterflick.com/datasets/latest.json` holds the current release
  tag in `releases.data.tag` (e.g. `20261201.073517`). Releases are
  published several times a day. The format is published as a JSON Schema
  at `/datasets/schema.json`.
- `index.json` (about 280 KB) holds `licence: "CC BY 4.0"`, `licenceUrl`,
  `terms`, and 523 venues with name, address, coordinates and data path.
- `venues/<id>.json` (50–240 KB) is an array of **showings** (a film or
  event), each with **performances**. Performance times are UTC Unix
  milliseconds, and `overview.duration` is in milliseconds.
- Files are served through Cloudflare with `cache-control: max-age=600`.
- A performance has **no ID of its own**. One sample contained the same
  showing at the same time on two screens.
- Files include performances that have **already started**.
- Publishing horizons vary widely: from 20 days (Everyman) to 190 days (Vue).
- `overview.year` is missing at the chains, but present at some venues (BFI,
  Prince Charles; checked 2026-12-01). Synopses and release dates come only
  from TMDB, which is excluded from the licence (below).
- Some venues never send a screen name (the Prince Charles Cinema), and a
  venue file can legitimately be empty (`[]`, e.g. Everyman on the Canal).

## Decisions

### 1. Scope: 77 venues, all in Greater London

All 74 venues of the five chains (Cineworld 12, ODEON 19, Vue 15,
Picturehouse 11, Everyman 17), plus three independents: **BFI Southbank**,
**BFI IMAX** (a separate venue in Clusterflick, `bfi.org.uk-imax`) and **The
Prince Charles Cinema**. Adding any other venue is a config change.

**Coverage was verified, not assumed.** Every venue's postcode was checked
with [postcodes.io](https://postcodes.io) (free, open ONS data):

- 75 are in the region "London" (Greater London).
- 2 use **terminated postcodes**: Cineworld Wembley `HA9 0RX` (terminated 2016) and Picturehouse Crouch End `N8 9BY` (2022). Their coordinates
  resolve to Brent and Haringey, so they are in London too.
- The venues cover 30 London boroughs.

The config generator repeats this check (falling back to coordinates when a
postcode isn't current) and refuses venues outside Greater London.

**ODEON Beckenham** (`BR3 1DY`, Bromley) was in the index on 2026-11-30 but
missing on 2026-12-01, the day the config was generated. It was added to the
config by hand. Ingestion skips it with a warning until it reappears, which is
exactly the "configured but missing" case in decision 2.

### 2. Venues are configured, not discovered

`src/config/venues.ts` is the source of truth: our slug, display name, chain,
region, neighbourhood, Clusterflick id, and authoritative listings source.

- It's drafted once by `scripts/generate-venue-config.ts`, then reviewed and
  maintained by hand.
- Ingestion creates and updates venues from it, taking the address and
  coordinates from Clusterflick's index, and writes `venue_sources`.
- **A source never creates venues by itself** (ADR 0002).
- A configured venue missing from the index is skipped with a warning. Chain
  venues in the index but not in the config are reported, never added.

Our slugs follow the Clusterflick id: `odeon.co.uk-greenwich` becomes
`odeon-greenwich`. They match the seed's slugs for the same cinemas, so the
same venue rows (and URLs) carry over from seed to real data.

### 3. Regions for filtering, neighbourhoods for display

There are two location fields, each with one job:

| Field                            | Example      | Used for                                 | Source                                                        |
| -------------------------------- | ------------ | ---------------------------------------- | ------------------------------------------------------------- |
| `venues.area` (now a **region**) | `south-east` | the "Area" filter (a handful of options) | Derived from the postcode (rules below), stored in the config |
| `venues.neighbourhood` (new)     | "Greenwich"  | shown under the venue name; search later | Curated in the config (drafted from the venue name)           |

Regions follow familiar London postcode areas:

| Region     | Postcode districts                 | Venues |
| ---------- | ---------------------------------- | ------ |
| Central    | EC, WC, W1, SW1, SE1, NW1, N1, N1C | 19     |
| North      | other N, EN                        | 10     |
| North West | other NW, HA                       | 7      |
| East       | E, IG, RM                          | 9      |
| South East | other SE, BR, DA                   | 11     |
| South West | other SW, CR, KT, SM               | 10     |
| West       | other W, TW, UB                    | 11     |

- **North West is separate from North** (decided 2026-12-01). With a single
  North, one filter option spanned Enfield to Ruislip (about 25 km) and held
  17 venues. Split, it holds Hampstead, Belsize Park, Swiss Cottage, Finchley
  Road, Wembley, Harrow and South Ruislip (HA4: Hillingdon borough, but
  commonly called North West London).
- **No per-venue overrides**: every venue's region follows the rules. Known
  borderline cases, accepted as they are: Maida Vale (W9 → West), Croydon
  (CR → South West), West Norwood (SE27 → South East).

- The column keeps its name, `area`, to avoid a rename migration; its values
  become region ids.
- The region ids and labels live in `src/domain/regions.ts`, which replaces
  the four neighbourhood-style areas used during development.
- Postcode search (roadmap) will add precise distance-based location later.

### 4. What we import

- **Categories:** `movie`, `multiple-movies` (e.g. double bills) and `shorts`.
  Quizzes, comedy, music, talks, workshops, events and TV are skipped.
- **Licence boundary:**
  - The `themoviedb` / `themoviedbs` objects are never stored, **except the
    TMDB id**, which the licence explicitly allows as a join key.
  - From `overview` we use only `duration` (runtime) and `classification`
    (certificate). Directors, actors, trailers and genres are left out: they
    are likely TMDB-derived, and Phase 5 fetches them from TMDB directly
    under its own terms.
  - `overview.year` is skipped too (decided 2026-12-01): some venues send
    it, but its licence status is unclear. To be revisited in Phase 5.
- **Occasions** (introduction, Q&A, in conversation, panel, guest appearance,
  live score, premiere, preview) are stored in a new `screenings.occasions`
  array, even before the UI shows them.

### 5. Screening identity: venue, showing, time and variant (never the screen)

A screening's `source_ref` is:

```
<clusterflick venue id>/<showingId>/<time ms>/<variant>
```

- **Venue id:** Clusterflick doesn't document `showingId` as globally unique
  (today it happens to start with the venue id), so venue identity is added
  explicitly.
- **No screen name** (decided 2026-12-01). Screens are missing at some
  venues (1,417 of 35,335 live performances; the Prince Charles Cinema sends
  none), and a renamed screen ("Screen 3" → "3") would otherwise change the
  identity, so an upsert would create a duplicate. Screen information is
  optional, stored internally only (`screenings.screen`), and **never shown
  in the public UI**: users get screen details from the cinema's booking
  site.
- **Variant: what makes two same-time screenings different choices for a
  user.** On 2026-12-01, 49 cases of the same showing at the same time
  existed across our 77 venues: 25 differed in format (2D vs 4DX 3D, ScreenX,
  IMAX), 4 in accessibility (e.g. audio-described or not), and 20 only in
  screen, booking URL, notes or availability. The variant is:
  - the **format signature**: the screening's formats, sorted (`imax`,
    `3d-4dx`, `35mm`...; `standard` when there's no special format), plus
  - the **accessibility signature** (`+ad`, `+subtitled`, `+hoh`, `+relaxed`,
    `+baby`, in that fixed order),
  - e.g. `standard`, `3d-4dx`, `standard+ad`, `imax+subtitled`.
  - One pure function builds it for every source and for the seed:
    `screeningVariant()` in `src/domain/screening-variant.ts`.
- **Never part of identity:** screen name, booking URL, availability
  (sold out), notes, and the order performances arrive in. These can change
  between releases without changing a screening's identity.
- **Same showing, time and variant = one screening.** Copies that differ
  only in screen, booking URL, notes or availability are merged into one
  screening (20 of the 49 cases):
  - It's **sold out only if every copy is**: otherwise there's still a way
    to book.
  - Its booking URL and notes come from a representative copy, chosen
    deterministically: available copies first, then by booking URL. A change
    of representative updates the screening; it never changes its identity.
  - The merge is counted in the run's stats, not as a rejection.
  - _Revised 2026-12-01, before implementation:_ an earlier draft numbered
    such copies `~2`, `~3` by booking URL, but numbering by any changeable
    field can't stay stable across releases, so they are merged instead.
- **Consequences:** adding or removing a 4DX or audio-described screening
  never changes the identity of the standard one next to it. If a
  screening's format or accessibility genuinely changes, its identity
  changes. A complete sync replaces the old row; an incomplete one keeps
  both until the next complete sync (decision 8), as with any other change.
- **Required tests (Step 4c):** identity is unchanged when, between releases:
  - booking URLs change;
  - performances arrive in a different order;
  - screens are renamed or missing;
  - availability changes;
  - another same-time screening (with a different or the same variant) is
    added or removed.

### 6. Film identity and stable URLs

Every film or programme has one unique **`films.identity_key`**
(`src/domain/film-keys.ts`), and a `films.kind` (`film` | `programme`):

Identity uses **the strongest evidence available**, computed from each
showing's own data, never from other venues, so it can't depend on which
venues a run includes or the order they arrive in:

| Tier | Case                                                         | `identity_key`                                   | Slug (assigned once, never changed)  |
| ---- | ------------------------------------------------------------ | ------------------------------------------------ | ------------------------------------ |
| 1    | A single film matched to TMDB                                | `tmdb:<id>` (and `films.tmdb_id`)                | `<title>-<tmdbId>`, e.g. `alien-348` |
| 2    | A shorts package with **at least 2** matched component films | `package:<sorted ids>`                           | `<title>`                            |
| 3    | A programme (`multiple-movies`, e.g. a double bill)          | `programme:clusterflick/<venue id>/<showing id>` | `<title>`                            |
| 4    | An unmatched film with a **generic title**                   | `event:clusterflick/<venue id>/<showing id>`     | `<title>`                            |
| 5    | Any other unmatched film                                     | `title:<normalised title>`                       | `<title>`, e.g. `the-four`           |

Taken slugs get `-2`, `-3`... in every case.

**Programmes (double bills and similar)** are standalone entries with their
own stable identity (decided 2026-12-01, refined in Step 4c):

- They're **never attached to a component film's TMDB id** (`tmdb_id` stays
  null), so a double bill never appears as a screening of only one of its
  films.
- **Keyed by the venue's own event** (`showingId`), not by TMDB ids:
  - Clusterflick lists the component films it _matched_, not the films a
    programme contains, so a "complete set" of TMDB ids can't be verified
    from the data.
  - Two programmes with the same films aren't necessarily the same programme
    ("Blade Runner: Double Feature" vs an all-nighter).
  - So different programmes are never merged: not by title, and not by the
    films they contain.
  - `showingId`s were stable between releases (checked 30 Nov → 1 Dec: every
    showing present in both kept its id and title).
- The component TMDB ids are stored (`films.component_tmdb_ids`) for linking
  later ("also showing as part of a double bill"), never for identity.
- **Trade-off:** the same programme at several venues becomes several
  entries. On 2026-12-01 this affected one programme: "The Lord of the Rings
  Trilogy (Extended Editions)" at three venues, which gets three pages.

- Display details are the most common value across the run's screenings
  (ties: the shortest). **Cut-short titles** ("…Came to...") only count if
  no venue gives a complete one.

**Why runtime isn't part of identity** (revised in Step 4d, replacing an
exact-runtime rule). For films matched to TMDB, i.e. known to be the same,
shown at 2+ venues on 2026-12-01 (152 films):

- only 58% report identical runtimes everywhere;
- 87% are within 5 min and 91% within 10 min;
- the rest differ by up to 66 min (Dune: Part Two runs 167–177 min by
  chain, so some chains include ads and trailers).

An exact match would duplicate many films, and a tolerance can't be a fixed
key (53 ≈ 59 ≈ 66 but 53 ≉ 66). So runtime is evidence for **review**, not
identity, and **each screening keeps its venue's own runtime**
(`screenings.runtime_minutes`) for end times later.

**Shorts packages (tier 2).** Clusterflick's `themoviedbs` appears only on
packages and lists the films they contain. "We're Going on a Bear Hunt + The
Tiger Who Came to Tea" is reported by 11 venues across Picturehouse, Vue and
ODEON with three titles (one cut short) and runtimes of 53, 59 and 60 min,
but always the same two films (431591, 644120). It is now one film.

- **At least 2 ids are required:** a single matched id could equally belong
  to a different package that shares one short, so with 0–1 ids the title
  rules (tiers 4–5) apply.
- **Remaining risk:** an incomplete list. A package of shorts A, B and C,
  with C unmatched, gets the same key as a package of exactly A and B. The
  run warns when a package's titles look unrelated (different first word).
- Programmes (tier 3) don't use component ids for identity: "The Lord of
  the Rings Trilogy: Extended Editions" and "…Theatrical Editions" have the
  same ids [120, 121, 122] but are different programmes.

**Generic titles (tier 4)** such as "Secret Screening", "Mystery Movie",
"Surprise Film", "Sneak Preview", "Film TBA" or "Members' Screening" say
nothing about which film is shown, so they are keyed by the venue's own
event and **never merged**, not across venues and not between a venue's
weekly events. The pattern list (`isGenericTitle`) is deliberately broad: a
false positive, such as a real film called "Mystery Road", only costs a
separate page per event, never a wrong merge.

**Other unmatched films (tier 5)** match on the normalised title, across
venues and chains: "The Four" at 3 ODEONs and "The Snowman…" at 7 (only one
of its two shorts matched, so it isn't a package) are one film each.

**Review warnings, never automatic splits.** A run reports an identity
matched by title or package whose evidence disagrees: runtimes more than 20
min apart, different certificates, or unrelated package titles. A person
decides, using the manual overrides list (ADR 0002, future work). None were
raised on 2026-12-01.

**Unavoidable ambiguity:**

- Two different unmatched films with the same non-generic title would share
  a page, until a warning or a person catches it.
- A generic title the pattern list misses would merge like any title.
- A venue reusing one title for different films can't be detected from the
  data.
- A wrong TMDB match by Clusterflick merges distinct films under one TMDB
  id. We can't detect it.

**Continuity: URLs survive identity changes.** An unmatched film's identity
can change: it gains a TMDB match, a package gains another matched film, or
a venue corrects its title.
The existing row is then re-keyed and keeps its slug, so its URL keeps
working, when **all** of these hold:

1. it isn't a programme or a TMDB-matched film (a `title:`, `package:` or
   `event:` identity);
2. its old identity has disappeared: no venue in this run still reports
   it, and it has no stored screenings at venues this run didn't process;
3. the new identity's screenings are currently stored against it, i.e. the
   same `source_ref`s. The evidence is the screenings, never the title, so
   unrelated films are never merged.

The strongest evidence wins, and each row is re-keyed at most once.

**What isn't preserved:** if the new identity already exists (e.g. the TMDB
film is already listed via other venues), the screenings move to it, and the
old row is removed once it has had no screenings for 30 days. Its URL then
stops working. Redirects are future work.

**Future UI grouping (not implemented).** The same programme at several
cinemas, or the same unmatched title at several venues, has separate
identities. A later UI step could group them for discovery, e.g. by
normalised title plus component TMDB ids, without merging their database
identities.

### 7. Sync state, retries, `--force` and `--venue`

**Three levels of per-venue sync state** in `venue_sources`, each a stronger
claim than the last:

| Level         | Meaning                                                                                                                                       | Columns                                          | Used for             |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | -------------------- |
| **Attempted** | Ingest looked at the venue, whatever happened                                                                                                 | `last_attempted_at`                              | Monitoring           |
| **Processed** | The release's file downloaded completely and parsed; valid screenings were upserted                                                           | `last_processed_release`, `last_processed_at`    | Retry eligibility    |
| **Complete**  | Processed, **and** the file was non-empty, every record validated and the deletion guard passed: our stored listings match the source exactly | `last_complete_release`, `last_complete_sync_at` | Deletions, freshness |

`last_error` says why the last attempt wasn't complete, and a complete sync
clears it.

| Outcome                                  | Attempted | Processed | Complete | Retried in the same release?        |
| ---------------------------------------- | --------- | --------- | -------- | ----------------------------------- |
| Missing from the index                   | ✓         |           |          | Yes (a cheap re-check, no download) |
| Download failed, truncated, invalid JSON | ✓         |           |          | Yes                                 |
| Empty file                               | ✓         | ✓         |          | No (same file, same result)         |
| Some records failed validation           | ✓         | ✓         |          | No                                  |
| Deletion guard tripped                   | ✓         | ✓         |          | No                                  |
| Everything valid, guard passed           | ✓         | ✓         | ✓        | No                                  |

**Retries are decided per venue, never per release.**

- A **normal run** processes the venues present in the index whose
  `last_processed_release` isn't the current release, and re-checks missing
  venues. When there is nothing to process and nothing missing, it ends at
  once ("up to date").
- Whether an earlier run for the release succeeded is irrelevant, so a
  successful run never blocks retries of its missing or failed venues.
- Within one release the index doesn't change, so a missing venue usually
  comes back with a later release. The re-check costs nothing, and keeps the
  venue visible as a warning on every run.
- **No unique index on `ingest_runs (source, release_tag)`.** The original
  "one successful run per release" index would reject the retry run that
  completes a release. Duplicate work is already prevented per venue, and
  concurrent runs by a PostgreSQL advisory lock (plus a GitHub Actions
  `concurrency` group for the scheduled workflow). `ingest_runs` is a log.
- **`ingest_runs.mode`** is `normal`, `forced` or `targeted`.
- **`--force`** (mode `forced`) reprocesses every present venue, even if
  already processed for this release.
- **`--venue <slug>`** (mode `targeted`) processes only that venue, even if
  already processed. An unknown slug aborts; a missing one is reported.

**Run status and the 25% threshold.** Two separate checks:

- **Missing venues** are warnings (`stats.missingVenues`) and don't change
  the status. But if **more than 25% of configured venues** are missing, the
  index itself is probably broken: the run aborts **before any writes**.
  (Doesn't apply to `--venue` runs.)
- **Download and parsing failures** count against the venues the run
  actually tried to download (missing venues are excluded from both counts):
  - none: `succeeded`;
  - up to 25%: `partial`;
  - more than 25%: `failed` (systemic). Venues that did process keep their
    writes, since each venue has its own transaction.
- Incomplete venues (empty, invalid records, guard tripped) are warnings,
  not failures.
- A run also fails without writing anything if `latest.json` or `index.json`
  is invalid, or the index's `licence` is no longer `CC BY 4.0`.

These rules are pure functions in `src/ingest/sync-plan.ts`, with regression
tests for each scenario above.

### 8. Deletions and freshness

**Deletions happen only on a complete sync** (decision 7). ADR 0002's rules
still apply (refined in Step 4d: "unseen" means **not in this run's incoming
set of `source_ref`s**, compared directly rather than via `last_seen_at`
timestamps, so it can't depend on clocks; `last_seen_at` is still written
for monitoring): one transaction per venue; upsert with `last_seen_at`; delete
only within the incoming range; never delete past screenings or anything
beyond the range; the venue must be mapped with Clusterflick as its
authoritative source. A complete sync means:

1. The venue file downloaded completely and parsed as valid JSON.
2. It wasn't empty.
3. **Every** showing and performance passed validation. Even one rejected
   record could make a real screening look "removed", so we don't delete.
4. The incoming count is at least 50% of the stored future screenings in
   the range (ADR 0002's safety guard).

Records we deliberately leave out (excluded categories, past performances,
unsafe booking URLs, which only drop the link) aren't validation failures and
never block deletions. Showings in excluded categories are skipped before
validation, so odd data in a quiz night can't block a cinema's deletions.
Unknown extra fields and new format values are tolerated rather than
rejected, so the source can grow without blocking deletions; fields we rely
on (times, titles, ids) are strict.

The runner (Step 4d) also checks that `index.json`'s release tag matches
`latest.json`'s. If a new release appeared between the two requests, the run
stops without writes, and the next run picks it up. A malformed index entry
fails only that venue.

**Freshness (staleness rule).** Every public screening query hides a venue's
screenings when its **last complete sync is more than 3 days old**:

- It applies to What's on, film pages, the films list, cinema pages and
  search alike, and to counts such as "showing at N cinemas", so pages never
  disagree. It's implemented once, as a shared SQL condition in
  `src/queries`, using `freshnessCutoff(now)` from `src/domain/freshness.ts`.
- The condition joins the screening's own source in `venue_sources`
  (`source = screenings.source`), so a venue switching sources needs no
  special case.
- Only a complete sync refreshes it: a missing, empty, truncated or
  partially invalid file can't keep stale listings on screen.
- It **hides; it never deletes**. Records stay intact and reappear after the
  next complete sync.
- A stale cinema page explains that listings are temporarily unavailable,
  instead of claiming there is nothing on.
- Three days is roughly 12 scheduled runs, so a short Clusterflick outage
  doesn't empty the site, but a closed cinema's listings disappear within
  days rather than weeks (ODEON publishes up to 84 days ahead).
- **Development seed listings are exempt** (source exactly `seed`). They
  have nothing to sync from, so they'd otherwise vanish three days after
  seeding. This gives real data no leeway: seed rows can't exist alongside
  ingested data or in production (decision 10). The rule is
  `isScreeningSourceFresh()` in `src/domain/freshness.ts`, and the SQL
  condition must match it.
- **To consider in Step 4e: a manual `--accept-shrink` override.** If a
  cinema genuinely cuts its programme by more than half, the 50% guard trips
  on every release, the venue never syncs completely, and its listings go
  stale after three days. An explicit, per-venue, logged override (e.g.
  `pnpm ingest --venue <slug> --accept-shrink`) could accept the smaller set
  once. It's not implemented, and the design is to be decided in Step 4e.

### 9. Data hygiene

- **Booking URLs must be `https:` or `http:`.** Anything else (e.g.
  `javascript:`) is dropped, because these URLs become clickable links.
- Notes: lines joined with " · ", trimmed, control characters removed,
  capped at 200 characters.
- Performances in the past, or more than 400 days ahead, are dropped.
- Formats: `source` (35mm, 70mm…), `presentation` (imax, 4dx, screenx,
  dolby-cinema) and `3d`. `2d` is the norm and isn't stored.
- Accessibility: `audioDescription`, `hardOfHearing`, `subtitled`, `relaxed`
  and `babyFriendly` map to our flags. `dogFriendly` is ignored (no column).

### 10. Seed data and real data never mix

- **Provenance is recorded, not inferred.** `venues.origin` and
  `films.origin` use a PostgreSQL enum, `row_origin` (`seed` | `ingest`), so
  the database rejects any other value. They are required on every insert
  (no default). Screenings and venue mappings already carry `source`, which
  is `seed` for seed rows.
- **Migration 0002 marks existing venues and films as `seed`**, after a
  guard checks that no real data can exist. It aborts if there is any
  ingest run, any screening whose source isn't `seed`, or any venue mapping
  whose source isn't `seed`.
- `pnpm ingest` refuses to run while **any** seed row exists: a screening or
  `venue_sources` row with source `seed`, or a venue or film with origin
  `seed`.
- `pnpm db:seed` refuses to run once any ingested row exists.
- **`pnpm db:seed:clear`** removes seed data:
  - **Only positively identified seed rows are deleted:** screenings and
    venue mappings with source `seed`, then films and venues with origin
    `seed`.
  - **A seed film or venue still referenced by non-seed data is kept** and
    reported. It never deletes a real film because it has no screenings, or
    a real venue because it's missing from the config.
  - **Dry run by default:** it prints what would be deleted and what would
    be kept, and changes nothing. Deleting needs an explicit `--confirm`.
  - Everything runs in **one transaction**. It recounts inside the
    transaction and aborts if the counts differ from the plan it printed.
  - It uses the same local-only guard as the seed.
  - Integration tests (against `london_cinema_test`) show that ingest-origin
    films and venues, and non-seed screenings and mappings, survive it, even
    with matching slugs, no screenings, or venues missing from the config.
- **First real import:** `db:seed:clear --confirm` deletes all seed rows,
  including the six seed venues that are also in the config. Ingest then
  recreates them from the config with the **same slugs**, so cinema URLs are
  unchanged. Seed films' slugs (`alien-1979`) don't survive. The real ones
  follow decision 6 (`alien-348`), which matters only locally.
- The seed stays available for offline UI work and tests. It can never reach
  production (Phase 2 guard).

### 11. Attribution

Clusterflick's licence page asks for credit "wherever the data appears", with
linked words, and asks us to say if the data was changed. The site footer
already reads "Screening data from **Clusterflick** (**CC BY 4.0**),
transformed and filtered by London Cinema", with both terms linked. That
matches the licence's suggested wording and placement. The README carries the
same credit, as will committed test fixtures (which also have TMDB fields
removed).

### 12. Politeness, scheduling and cost

- Downloads happen only for a new tag or for venues still to retry: 4 in
  parallel, a 30-second timeout, 3 retries with backoff, and a plain
  `User-Agent: LondonCinema/0.1`. That's about 15 MB per full release.
- Raw files are kept in `.cache/ingest/<tag>/` (git-ignored) so transforms
  can be re-run without downloading again (implemented in Step 4f: atomic
  writes, never reused across releases, newest 3 releases kept,
  `--no-cache`).
- Scheduling uses GitHub Actions cron, four times a day. It's enabled once a
  production database exists, which comes with deployment. Until then, ingest
  runs manually and locally.
- Everything stays free: Clusterflick (free), Neon free tier (about 30k
  future screenings, tens of MB), GitHub Actions (unlimited for public
  repositories). No paid services.

### 13. Data retention and cleanup (decided 2026-12-01, Step 4f)

After every `succeeded` or `partial` run, inside its advisory lock
(`src/ingest/cleanup.ts`):

- **Past screenings** are deleted **7 days after they started**. No page
  shows them; a week of history helps debugging. Seed rows and future
  screenings can never match.
- **Ingested films** are deleted only when they have **no screenings left**
  and the source **hasn't reported them for 90 days**
  (`films.last_seen_at`, set on every run; migration `0005`). Seed films are
  never touched.
- **Venues are never deleted** (they're configured, ADR 0003 decision 2).
- **Safeguards:**
  - skipped if the clock is earlier than the last finished run;
  - skipped if a rule would delete more than its cap (20,000 screenings or
    1,000 films per run);
  - one transaction that re-checks the planned counts;
  - never after a failed run;
  - dry runs report the counts;
  - `--no-cleanup` skips it.
- **A film that returns** after deletion is created again by normal
  ingestion. It keeps its old slug if that's still free; otherwise it gets
  `-2`.

**URL and SEO implications of deleting films:**

- While a film row exists, its identity and URL never change (decision 6).
  Its page keeps working after its last screening, with an empty schedule.
- After deletion (at least 90 days unseen and no screenings), its URL returns
  **404**. Search engines drop it after recrawling; external links and
  bookmarks break.
- If the same film returns later, it usually gets the same slug back (it's
  built from the title and TMDB id), so old links work again. If the slug
  was taken meanwhile, it gets a new one.
- Mitigations for a later phase: a `film_slug_redirects` table (301 from
  deleted or changed slugs to the current film), `410 Gone` for deliberately
  removed films, and a sitemap that lists only films with upcoming
  screenings.

### 14. Accepting a genuine shrink (decided 2026-12-01, Step 4f)

When a cinema genuinely cuts its programme by more than half, the 50% guard
trips on every release and the venue would go stale. A person can accept
it, **for one venue and the one release they reviewed**:

```
pnpm ingest --venue <slug> --accept-shrink --dry-run
pnpm ingest --venue <slug> --accept-shrink --release <tag> --expect-deletions <n>
```

- Only with `--venue`. Refused unless the guard tripped for **that venue in
  that release**.
- Refused, writing nothing, if the current release differs from the
  reviewed `--release`.
- If the number of deletions differs from `--expect-deletions`, the venue's
  transaction is rolled back: nothing changes.
- Only the 50% guard is overridden. The file must still be complete,
  non-empty and fully valid.
- Recorded in `ingest_runs.stats.acceptedShrink` (venue, release, stored,
  incoming, deleted).
- Never automatic.

## Consequences

- **Good:**
  - Real listings for 77 venues, with deletions that a bad download can't
    trigger.
  - Missing and failed venues retry automatically, and stale listings hide
    themselves after 3 days without deleting anything.
  - URLs survive a film gaining a TMDB match.
- **Good:** every rule above is a pure, unit-tested function. The network and
  database layers stay thin.
- **Bad:** until Phase 5, films have no year, overview or poster, because
  those are TMDB data.
- **Bad:** the config is curated, so new chain venues need a (reported)
  one-line addition.
- **Bad:** if a film's TMDB id already exists on another row, its old URL
  stops working. Redirects are future work.
