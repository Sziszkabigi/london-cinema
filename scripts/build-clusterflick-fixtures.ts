/**
 * Builds small, licence-safe test fixtures from Clusterflick's live data:
 *
 *   pnpm exec tsx scripts/build-clusterflick-fixtures.ts
 *
 * Writes to src/ingest/sources/clusterflick/fixtures/. Re-running replaces
 * the fixtures with today's data, so review the diff (and the tests) after.
 *
 * Licence safety (ADR 0001, ADR 0003): Clusterflick's data is CC BY 4.0
 * except its `themoviedb` fields. The fixtures keep only the TMDB id (allowed
 * as a join key) and drop TMDB titles, dates and summaries. To be
 * conservative they also blank overview fields that may be TMDB-derived
 * (directors, actors, genres, trailer, year). Everything else is unchanged
 * apart from being trimmed to a sample. See fixtures/README.md.
 *
 * Downloads: latest.json, index.json and four venue files, through the same
 * polite client the ingest uses.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createClusterflickClient } from "@/ingest/sources/clusterflick/client";

const OUT = join(process.cwd(), "src/ingest/sources/clusterflick/fixtures");

/** Chosen for variety: a chain multiplex, a repertory venue, no screens, extra categories. */
const VENUES = [
  "odeon.co.uk-greenwich", // IMAX, 3D, Q&A, missing certificates
  "bfi.org.uk-southbank", // many categories, 35mm, occasions, a double bill
  "princecharlescinema.com", // no screen names, 35mm/70mm, double features
  "picturehouses.com-the-ritzy", // quizzes, music and comedy (excluded)
];

const SHOWINGS_PER_VENUE = 8;
const PERFORMANCES_PER_SHOWING = 3;

type Json = Record<string, unknown>;

function sanitiseShowing(showing: Json): Json {
  const out: Json = { ...showing };
  const tmdb = showing.themoviedb as Json | undefined;
  if (tmdb) out.themoviedb = { id: tmdb.id };
  const tmdbs = showing.themoviedbs as Json[] | undefined;
  if (tmdbs) out.themoviedbs = tmdbs.map((t) => ({ id: t.id }));

  const overview = { ...(showing.overview as Json) };
  overview.directors = [];
  overview.actors = [];
  overview.categories = [];
  delete overview.trailer;
  delete overview.year;
  out.overview = overview;

  out.performances = (showing.performances as Json[]).slice(
    0,
    PERFORMANCES_PER_SHOWING,
  );
  return out;
}

/** A varied sample: each category, occasions, formats, then plain movies. */
function sample(showings: Json[]): Json[] {
  const picked = new Set<Json>();
  const take = (predicate: (s: Json) => boolean) => {
    const found = showings.find((s) => !picked.has(s) && predicate(s));
    if (found && picked.size < SHOWINGS_PER_VENUE) picked.add(found);
  };
  const perfs = (s: Json) => s.performances as Json[];
  for (const category of new Set(showings.map((s) => s.category))) {
    take((s) => s.category === category);
  }
  take((s) => perfs(s).some((p) => Object.keys(p.occasions as Json).length));
  take((s) => perfs(s).some((p) => Object.keys(p.format as Json).length));
  take((s) => s.themoviedb === undefined && s.category === "movie");
  take((s) => (s.overview as Json).classification === undefined);
  while (picked.size < SHOWINGS_PER_VENUE && picked.size < showings.length) {
    take(() => true);
  }
  return showings.filter((s) => picked.has(s));
}

async function main() {
  const client = createClusterflickClient();
  mkdirSync(join(OUT, "venues"), { recursive: true });

  const tag = await client.getLatestReleaseTag();
  const index = await client.getIndex();
  writeFileSync(
    join(OUT, "latest.json"),
    JSON.stringify(
      {
        generatedAt: index.generatedAt,
        releases: { data: { tag } },
      },
      null,
      2,
    ) + "\n",
  );
  writeFileSync(
    join(OUT, "index.json"),
    JSON.stringify(
      {
        ...index,
        venues: Object.fromEntries(VENUES.map((id) => [id, index.venues[id]])),
      },
      null,
      2,
    ) + "\n",
  );

  for (const id of VENUES) {
    const entry = index.venues[id] as { data: string };
    const file = (await client.getVenueFile(entry.data)) as Json[];
    const fixture = sample(file).map(sanitiseShowing);
    writeFileSync(
      join(OUT, "venues", `${id}.json`),
      JSON.stringify(fixture, null, 2) + "\n",
    );
    console.log(`${id}: ${fixture.length} of ${file.length} showings`);
  }
  console.log(`Release ${tag} → ${OUT}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
