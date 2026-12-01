/**
 * Seeds the LOCAL database with fake data: `pnpm db:seed`.
 *
 * Re-runnable without duplicates:
 * - venues and films are upserted by slug (insert, or update if they exist)
 *   and marked `origin: "seed"`, so `db:seed:clear` can identify them;
 * - venue mappings are inserted only if missing. (Seed screenings are exempt
 *   from the 3-day staleness rule by their source, so no sync times are
 *   recorded: see src/domain/freshness.ts);
 * - screenings from the "seed" source are replaced: deleted, then inserted
 *   again for the current seed window (dates are relative to today, so
 *   re-running on another day moves the screenings along).
 * Rows from other sources (e.g. real ingested data) are never touched.
 *
 * Refuses once real ingested data exists (seed and real data never mix;
 * `pnpm db:seed:clear` removes seed data).
 *
 * Everything runs in one transaction: if any step fails, nothing changes.
 */
import { eq } from "drizzle-orm";
import { getServerEnv } from "@/config/env";
import { titleKey, tmdbKey } from "@/domain/film-keys";
import { londonDateOf } from "@/domain/london-time";
import { closeDb, getDb } from "@/db/client";
import { countIngestedRows } from "@/db/provenance";
import { films, screenings, venueSources, venues } from "@/db/schema";
import { buildSeedScreenings } from "./build";
import { SEED_FILMS, SEED_PROGRAMME, SEED_SOURCE, SEED_VENUES } from "./data";
import { assertSafeSeedTarget } from "./safety";

async function main() {
  // 1. Safety first, before any connection is opened.
  const { DATABASE_URL } = getServerEnv();
  assertSafeSeedTarget(DATABASE_URL, process.env.NODE_ENV);

  const today = londonDateOf(new Date());
  const seedScreenings = buildSeedScreenings(today, SEED_PROGRAMME);
  console.log(`Seeding local database (today in London: ${today}) ...`);
  const now = new Date();

  // Seed and real data never mix (ADR 0003, decision 10).
  const ingested = await countIngestedRows(getDb());
  if (ingested > 0) {
    throw new Error(
      `Refusing to seed: ${ingested} rows of real ingested data exist. Seed and real data never mix.`,
    );
  }

  const result = await getDb().transaction(async (tx) => {
    // 2. Venues: upsert by slug, and make sure each has its "seed" mapping.
    const venueIds = new Map<string, number>();
    for (const { slug, ...details } of SEED_VENUES) {
      const [row] = await tx
        .insert(venues)
        .values({ slug, ...details, origin: "seed" })
        .onConflictDoUpdate({
          target: venues.slug,
          set: { ...details, updatedAt: now },
        })
        .returning({ id: venues.id });
      venueIds.set(slug, row.id);

      await tx
        .insert(venueSources)
        .values({ venueId: row.id, source: SEED_SOURCE, sourceRef: slug })
        .onConflictDoNothing();
    }

    // 3. Films: upsert by slug.
    const filmIds = new Map<string, number>();
    for (const { slug, ...film } of SEED_FILMS) {
      // Same identity keys as ingestion (src/domain/film-keys.ts).
      const identityKey =
        film.tmdbId !== null ? tmdbKey(film.tmdbId) : titleKey(film.title);
      const details = { ...film, identityKey, kind: "film" as const };
      const [row] = await tx
        .insert(films)
        .values({ slug, ...details, origin: "seed" })
        .onConflictDoUpdate({
          target: films.slug,
          set: { ...details, updatedAt: now },
        })
        .returning({ id: films.id });
      filmIds.set(slug, row.id);
    }

    // 4. Screenings: replace everything from the seed source.
    const removed = await tx
      .delete(screenings)
      .where(eq(screenings.source, SEED_SOURCE))
      .returning({ id: screenings.id });

    const rows = seedScreenings.map(({ venueSlug, filmSlug, ...screening }) => {
      const venueId = venueIds.get(venueSlug);
      const filmId = filmIds.get(filmSlug);
      if (venueId === undefined || filmId === undefined) {
        throw new Error(`Unknown venue or film in ${screening.sourceRef}`);
      }
      return { ...screening, venueId, filmId, source: SEED_SOURCE };
    });
    await tx.insert(screenings).values(rows);

    return { removed: removed.length, inserted: rows.length };
  });

  console.log(`✓ ${SEED_VENUES.length} venues, ${SEED_FILMS.length} films`);
  console.log(
    `✓ ${result.inserted} screenings (replaced ${result.removed} previous seed screenings)`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("✗ Seeding failed:");
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(closeDb);
