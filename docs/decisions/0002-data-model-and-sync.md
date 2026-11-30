# 2. Data model identity, flag semantics and the screening sync policy

- **Status:** Accepted
- **Date:** 2026-11-30
- **Related:** [0001: data source](0001-data-source.md), `src/db/schema.ts`

## Context

The first source is Clusterflick, but we plan to add others (for example a
direct Vue source, and independent cinemas). Before creating the first
migration, we settled how rows are identified across sources, what the boolean
flags mean, and how ingestion handles screenings that change or disappear.
Ingestion itself is built in Phase 4. This ADR records the rules it must
follow.

## Decisions

### 1. Identity: how duplicates are prevented

| Entity    | Identity                                                                                              | How a second source avoids duplicates                                                                                                                               |
| --------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Venue     | Our own curated list (`src/config/venues.ts`), unique `slug`                                          | Each source's venue id is mapped in **`venue_sources`** (`UNIQUE (source, source_ref)` and `UNIQUE (venue_id, source)`). Sources never create venues by themselves. |
| Film      | `tmdb_id` (unique, nullable). Unmatched films fall back to a unique `slug` (normalised title + year). | Every source's titles are matched to TMDB, so the same film arrives with the same `tmdb_id`. A manual overrides list fixes wrong matches.                           |
| Screening | `UNIQUE (source, source_ref)`                                                                         | **One authoritative source per venue** (below), so screenings from two sources are never merged.                                                                    |

Screenings have no reliable cross-source natural key. Times differ by minutes,
screen names differ, and the same film can legitimately start at the same time
on two screens. So we avoid merging altogether.

### 2. One authoritative listings source per venue

Each venue's screenings come from **exactly one source at a time**, configured
in `src/config/venues.ts` (e.g. `listingsSource: "clusterflick"`). Other
sources may still provide venue metadata, but not screenings for that venue.

### 3. Flag semantics: `sold_out` and accessibility flags

All are `NOT NULL DEFAULT false`, with this meaning:

- `true`: the source explicitly reports it.
- `false`: **not indicated** by the source (not "confirmed absent").

Sources only label special screenings and never send explicit negatives, so a
nullable "unknown" would in practice mean the same as `false`. It would also
make every filter error-prone, because `WHERE NOT subtitled` silently skips
`NULL` rows. **The UI shows badges for `true` values only**, and never claims
"not subtitled" or "seats available". If a source ever reports explicit
negatives, we'll revisit this.

### 4. Screening sync policy (Phase 4)

Sources have no "cancelled" status: a removed or cancelled screening simply
stops appearing. Each venue is therefore synced as a **snapshot**, in **one
transaction per venue**:

1. **Upsert** every incoming screening on `(source, source_ref)` and set
   `last_seen_at` to the run's start time.
2. Compute the **incoming range**: from the run's start time (`now`) to the
   latest `starts_at` in the incoming data for that venue.
3. **Delete** this venue's screenings whose `starts_at` is **within the
   incoming range** and that are either
   - from the authoritative source but **not seen in this run**
     (`last_seen_at < run start`), or
   - from **any other source**, i.e. a previous authoritative source (see 5).
4. **Never delete outside the incoming range.**
   - **Past screenings** are never touched by sync. A separate cleanup removes
     screenings older than a retention period (e.g. 30 days).
   - **Screenings beyond the latest incoming date** are kept. Sources publish
     different horizons (one might list 7 days ahead, another 30), so absence
     beyond the horizon means "not published yet", not "removed".

**Safety guard.** If a venue's incoming data is empty, or much smaller than the
existing future screenings in the same range (threshold decided in Phase 4,
e.g. under 50%), **skip step 3 for that venue** and record a warning on the
`ingest_runs` row. A broken download must never empty the site.

**Hard delete.** Removed screenings are deleted, not soft-deleted. We can't
tell "cancelled" from "moved" or "corrected", and nothing references screenings
yet. Revisit if we add saved or bookmarked screenings.

### 5. Switching a venue's authoritative source

Changing `listingsSource` for a venue (e.g. Clusterflick → Vue) must not leave
duplicates. This is handled by rule 3's "any other source" clause, which still
respects the incoming range:

- On the new source's first successful sync, future screenings from the
  previous source **within the new data's date range** are deleted and replaced.
- Previous-source screenings **beyond** that range stay until the new source
  covers those dates (then they're replaced) or until they pass.
- The safety guard applies. If the new source's first sync fails or looks
  wrong, nothing from the previous source is deleted.
- Add the new source's `venue_sources` mapping before switching.

This behaviour was simulated in SQL against the initial migration: a switch
with new data for 1–7 December removed the old source's screenings for those
days, kept its 8–20 December screenings, and left past screenings untouched.

## Deferred to later migrations

These were discussed and agreed, but are added when there's real data to
design from.

**TMDB details (Phase 5, migration `0001`).**

- `genres` and `film_genres`: many-to-many, using TMDB genre ids.
- `films.original_language` (ISO 639-1) and `films.original_title`.
- `people` and `film_credits`: role cast or director, plus character and
  order. This allows director and actor pages and filters.
- `films.trailer_youtube_key`.
- `films.tmdb_vote_average` and `films.tmdb_vote_count`.

**Ratings licensing.** Show **TMDB ratings only**. IMDb, Rotten Tomatoes,
Metacritic and Letterboxd scores have no free API we may republish from, and
IMDb's datasets are non-commercial only. Link out to those sites instead. Note
that TMDB's API terms are also non-commercial by default, so commercial use
would need a TMDB agreement.

**Ticket prices** (once a reliable source exists). A separate
`screening_prices` table, because one screening has many prices:

- Columns: `screening_id` (cascade), `ticket_type`, `amount_minor` (integer
  pence, never floating point), `currency` (ISO 4217 `char(3)`, default `GBP`),
  `includes_fees`, `fetched_at`.
- Constraint: `UNIQUE (screening_id, ticket_type)`.

## Consequences

- **Good:** adding a source never duplicates venues or films, and duplicate
  screenings are prevented by design rather than by fuzzy matching.
- **Good:** sync is safe against partial or failed downloads, and against
  sources with different publishing horizons.
- **Bad:** we can't combine screenings from two sources for the same venue
  (e.g. a chain's regular listings plus a separate events feed). If that's ever
  needed, it needs a new decision.
- **Bad:** `false` flags can't express "confirmed absent". This is acceptable,
  since no source provides it.
