import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { closeDb, getDb } from "@/db/client";
import { films, screenings, venueSources, venues } from "@/db/schema";
import { londonDateOf } from "@/domain/london-time";
import { resetDatabase } from "@/test/db";
import { getNextScreeningAt, hasFreshListings } from "./cinemas";
import { getUpcomingScreenings } from "./film";
import { listFilmsShowing } from "./films";
import { getListingFilterOptions, getWhatsOn } from "./whats-on";

const NOW = new Date("2027-01-10T12:00:00Z");
const DAY = 86_400_000;
const STARTS = new Date(NOW.getTime() + 6 * 3_600_000); // tonight
const date = londonDateOf(STARTS);

/**
 * One venue + film + screening, from `source`, whose mapping last synced
 * completely at `syncedAt` (null = never).
 */
async function venueWithScreening(
  slug: string,
  source: string,
  syncedAt: Date | null,
): Promise<{ venueId: number; filmId: number }> {
  const db = getDb();
  const [venue] = await db
    .insert(venues)
    .values({
      slug,
      name: slug,
      address: "London",
      area: "central",
      origin: source === "seed" ? "seed" : "ingest",
    })
    .returning({ id: venues.id });
  await db.insert(venueSources).values({
    venueId: venue.id,
    source,
    sourceRef: slug,
    lastCompleteSyncAt: syncedAt,
  });
  const [film] = await db
    .insert(films)
    .values({
      slug: `film-${slug}`,
      title: `Film at ${slug}`,
      identityKey: `title:film at ${slug}`,
      origin: source === "seed" ? "seed" : "ingest",
    })
    .returning({ id: films.id });
  await db.insert(screenings).values({
    venueId: venue.id,
    filmId: film.id,
    startsAt: STARTS,
    source,
    sourceRef: `${slug}/1`,
  });
  return { venueId: venue.id, filmId: film.id };
}

beforeEach(resetDatabase);
afterAll(closeDb);

describe("the staleness rule in every public query", () => {
  test("fresh (synced 1 day ago), stale (4 days), never synced, and seed", async () => {
    const fresh = await venueWithScreening(
      "fresh",
      "clusterflick",
      new Date(NOW.getTime() - DAY),
    );
    const stale = await venueWithScreening(
      "stale",
      "clusterflick",
      new Date(NOW.getTime() - 4 * DAY),
    );
    const never = await venueWithScreening("never", "clusterflick", null);
    const seed = await venueWithScreening("seed", "seed", null);

    // What's on (and the cinema page, which reuses it)
    const listed = (await getWhatsOn({ date, areas: [], cinemas: [] }, NOW))
      .map((l) => l.film.slug)
      .sort();
    expect(listed).toEqual(["film-fresh", "film-seed"]);

    // Filter options mark only cinemas with visible screenings as having them
    const options = await getListingFilterOptions(
      { date, areas: [], cinemas: [] },
      NOW,
    );
    expect(
      options.cinemas
        .filter((c) => c.hasScreenings)
        .map((c) => c.slug)
        .sort(),
    ).toEqual(["fresh", "seed"]);

    // Films list (and its counts)
    const filmsShowing = (await listFilmsShowing({}, NOW))
      .map((f) => f.film.slug)
      .sort();
    expect(filmsShowing).toEqual(["film-fresh", "film-seed"]);

    // Film pages
    expect(await getUpcomingScreenings(fresh.filmId, NOW)).toHaveLength(1);
    expect(await getUpcomingScreenings(stale.filmId, NOW)).toEqual([]);
    expect(await getUpcomingScreenings(never.filmId, NOW)).toEqual([]);
    expect(await getUpcomingScreenings(seed.filmId, NOW)).toHaveLength(1);

    // Cinema pages: next screening and the "temporarily unavailable" state
    expect(await getNextScreeningAt(fresh.venueId, NOW, NOW)).toEqual(STARTS);
    expect(await getNextScreeningAt(stale.venueId, NOW, NOW)).toBeNull();
    expect(await hasFreshListings(fresh.venueId, NOW)).toBe(true);
    expect(await hasFreshListings(stale.venueId, NOW)).toBe(false);
    expect(await hasFreshListings(never.venueId, NOW)).toBe(false);
    expect(await hasFreshListings(seed.venueId, NOW)).toBe(true);
  });

  test("exactly at the three-day cutoff is still fresh", async () => {
    await venueWithScreening(
      "edge",
      "clusterflick",
      new Date(NOW.getTime() - 3 * DAY),
    );
    expect(
      await getWhatsOn({ date, areas: [], cinemas: [] }, NOW),
    ).toHaveLength(1);
  });

  test("hiding never deletes: the stale screening is still stored", async () => {
    await venueWithScreening(
      "stale",
      "clusterflick",
      new Date(NOW.getTime() - 10 * DAY),
    );
    expect(await getWhatsOn({ date, areas: [], cinemas: [] }, NOW)).toEqual([]);
    expect(await getDb().select().from(screenings)).toHaveLength(1);
  });
});
