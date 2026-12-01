# Clusterflick test fixtures

Small samples of real data, used by the tests of the Clusterflick schemas
and (from Step 4c) the transform.

**Source and licence:** screening data from
[Clusterflick](https://clusterflick.com), licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Release
`20261201.073517`, downloaded on 2026-12-01 from
`https://clusterflick.com/datasets/`.

**Changes made** (as CC BY asks us to say):

- Trimmed to 8 showings per venue (chosen for variety), with at most 3
  performances each, and `index.json` reduced to these four venues.
- `themoviedb` / `themoviedbs` reduced to the TMDB `id`. TMDB data isn't
  covered by Clusterflick's licence; the id is allowed as a join key.
- `overview.directors`, `actors` and `categories` emptied, and `trailer` and
  `year` removed, because they may be TMDB-derived.

**Venues:** ODEON Greenwich, BFI Southbank, The Prince Charles Cinema and
Picturehouse The Ritzy.

**Regenerate:** `pnpm exec tsx scripts/build-clusterflick-fixtures.ts`
(downloads today's data, so tests that count records may need updating).
Never commit unsanitised downloads.
