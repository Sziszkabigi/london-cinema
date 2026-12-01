import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { closeDb, getDb } from "@/db/client";
import { countIngestedRows, countSeedRows } from "@/db/provenance";
import { films, screenings, venueSources, venues } from "@/db/schema";
import { resetDatabase } from "@/test/db";
import { clearSeedData } from "./clear";

const db = () => getDb();
const STARTS = new Date("2027-01-11T19:00:00Z");

async function venue(slug: string, origin: "seed" | "ingest") {
  const [row] = await db()
    .insert(venues)
    .values({ slug, name: slug, address: "London", origin })
    .returning({ id: venues.id });
  return row.id;
}
async function film(
  slug: string,
  origin: "seed" | "ingest",
  key = `title:${slug}`,
) {
  const [row] = await db()
    .insert(films)
    .values({ slug, title: slug, identityKey: key, origin })
    .returning({ id: films.id });
  return row.id;
}
async function screening(
  venueId: number,
  filmId: number,
  source: string,
  ref: string,
) {
  await db()
    .insert(screenings)
    .values({ venueId, filmId, startsAt: STARTS, source, sourceRef: ref });
}

/**
 * A mixed database: seed data, plus real data in every awkward shape:
 * a real film with no screenings, a real venue not in any config, a real
 * film whose slug looks like a seed slug, and real screenings that refer to
 * a seed film and a seed venue.
 */
async function mixedDatabase() {
  const seedVenue = await venue("vue-islington", "seed");
  const seedVenueUsedByReal = await venue(
    "seed-venue-with-real-mapping",
    "seed",
  );
  const seedFilm = await film("alien-1979", "seed", "tmdb:348");
  const seedFilmUsedByReal = await film("secret-screening", "seed");
  await db()
    .insert(venueSources)
    .values([
      { venueId: seedVenue, source: "seed", sourceRef: "vue-islington" },
      { venueId: seedVenueUsedByReal, source: "seed", sourceRef: "x" },
      {
        venueId: seedVenueUsedByReal,
        source: "clusterflick",
        sourceRef: "real.example",
      },
    ]);
  await screening(seedVenue, seedFilm, "seed", "seed/1");
  await screening(seedVenue, seedFilmUsedByReal, "seed", "seed/2");

  const realVenue = await venue("odeon-greenwich", "ingest");
  const realVenueNotConfigured = await venue("closed-cinema", "ingest");
  const realFilmNoScreenings = await film("old-film-1", "ingest", "tmdb:1");
  const realFilmSeedLikeSlug = await film("alien-1979-2", "ingest", "tmdb:2");
  await db().insert(venueSources).values({
    venueId: realVenue,
    source: "clusterflick",
    sourceRef: "odeon.example",
  });
  await screening(
    realVenue,
    realFilmSeedLikeSlug,
    "clusterflick",
    "odeon.example/1",
  );
  await screening(
    realVenue,
    seedFilmUsedByReal,
    "clusterflick",
    "odeon.example/2",
  );
  return { realVenueNotConfigured, realFilmNoScreenings };
}

beforeEach(resetDatabase);
afterAll(closeDb);

describe("db:seed:clear", () => {
  test("dry run: reports, changes nothing", async () => {
    await mixedDatabase();
    const before = await countSeedRows(db());
    const report = await clearSeedData(db(), { apply: false });
    expect(report).toEqual({
      screenings: 2,
      venueMappings: 2,
      films: 1, // alien-1979; secret-screening is used by a real screening
      venues: 1, // vue-islington; the other has a real mapping
      keptFilms: ["secret-screening"],
      keptVenues: ["seed-venue-with-real-mapping"],
      applied: false,
    });
    expect(await countSeedRows(db())).toBe(before);
  });

  test("--confirm deletes only positively identified, unreferenced seed rows", async () => {
    const real = await mixedDatabase();
    const realBefore = await countIngestedRows(db());
    await clearSeedData(db(), { apply: true });

    // Every real row survives, including the awkward ones.
    expect(await countIngestedRows(db())).toBe(realBefore);
    expect(
      await db()
        .select()
        .from(venues)
        .where(eq(venues.id, real.realVenueNotConfigured)),
    ).toHaveLength(1);
    expect(
      await db()
        .select()
        .from(films)
        .where(eq(films.id, real.realFilmNoScreenings)),
    ).toHaveLength(1);
    expect(
      await db().select().from(films).where(eq(films.slug, "alien-1979-2")),
    ).toHaveLength(1);

    // Seed rows: gone, except those real data still refers to.
    expect(
      (
        await db()
          .select({ slug: films.slug })
          .from(films)
          .where(eq(films.origin, "seed"))
      ).map((f) => f.slug),
    ).toEqual(["secret-screening"]);
    expect(
      (
        await db()
          .select({ slug: venues.slug })
          .from(venues)
          .where(eq(venues.origin, "seed"))
      ).map((v) => v.slug),
    ).toEqual(["seed-venue-with-real-mapping"]);
    expect(
      await db().select().from(screenings).where(eq(screenings.source, "seed")),
    ).toEqual([]);
  });

  test("on seed data only (the first-import case), everything seed goes", async () => {
    const v = await venue("vue-islington", "seed");
    const f = await film("alien-1979", "seed");
    await db()
      .insert(venueSources)
      .values({ venueId: v, source: "seed", sourceRef: "vue-islington" });
    await screening(v, f, "seed", "seed/1");
    await clearSeedData(db(), { apply: true });
    expect(await countSeedRows(db())).toBe(0);
    expect(await countIngestedRows(db())).toBe(0);
  });

  test("running it twice is harmless", async () => {
    await mixedDatabase();
    await clearSeedData(db(), { apply: true });
    const second = await clearSeedData(db(), { apply: true });
    expect(second).toMatchObject({
      screenings: 0,
      venueMappings: 0,
      films: 0,
      venues: 0,
    });
  });
});
