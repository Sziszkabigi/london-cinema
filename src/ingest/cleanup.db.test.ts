import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { closeDb, getDb } from "@/db/client";
import { films, ingestRuns, screenings, venues } from "@/db/schema";
import { resetDatabase } from "@/test/db";
import { cleanup } from "./cleanup";

const NOW = new Date("2027-03-01T12:00:00Z");
const DAY = 86_400_000;
const ago = (days: number) => new Date(NOW.getTime() - days * DAY);
const db = () => getDb();

let venueId: number;
async function film(
  slug: string,
  lastSeenDaysAgo: number,
  origin: "ingest" | "seed" = "ingest",
) {
  const [row] = await db()
    .insert(films)
    .values({
      slug,
      title: slug,
      identityKey: `title:${slug}`,
      origin,
      lastSeenAt: ago(lastSeenDaysAgo),
    })
    .returning({ id: films.id });
  return row.id;
}
let ref = 0;
async function screening(
  filmId: number,
  startsDaysAgo: number,
  source = "clusterflick",
) {
  await db()
    .insert(screenings)
    .values({
      venueId,
      filmId,
      startsAt: ago(startsDaysAgo),
      source,
      sourceRef: `r${++ref}`,
    });
}
const slugs = async () =>
  (await db().select({ slug: films.slug }).from(films))
    .map((f) => f.slug)
    .sort();

beforeEach(async () => {
  await resetDatabase();
  const [v] = await db()
    .insert(venues)
    .values({ slug: "v", name: "V", address: "London", origin: "ingest" })
    .returning({ id: venues.id });
  venueId = v.id;
});
afterAll(closeDb);

describe("cleanup", () => {
  test("past screenings: only those that started more than 7 days ago", async () => {
    const f = await film("f", 0);
    await screening(f, 8); // deleted
    await screening(f, 7.01); // deleted
    await screening(f, 6.99); // kept
    await screening(f, 1); // kept
    await screening(f, -3); // future: kept
    const report = await cleanup(db(), { now: NOW, apply: true });
    expect(report).toEqual({ screenings: 2, films: 0, applied: true });
    expect(await db().select().from(screenings)).toHaveLength(3);
  });

  test("films: only ingested, with no screenings left, unseen for 90 days", async () => {
    await film("gone-long-ago", 91); // deleted
    const pastOnly = await film("only-old-screenings", 120); // deleted with its screening
    await screening(pastOnly, 30);
    const recent = await film("recent-screening", 120); // kept: screening within 7 days
    await screening(recent, 2);
    const future = await film("future-screening", 200); // kept: a future screening
    await screening(future, -10);
    await film("seen-recently", 89); // kept: seen within 90 days
    await film("seed-film", 400, "seed"); // kept: never touches seed
    const report = await cleanup(db(), { now: NOW, apply: true });
    expect(report).toMatchObject({ films: 2, applied: true });
    expect(await slugs()).toEqual([
      "future-screening",
      "recent-screening",
      "seed-film",
      "seen-recently",
    ]);
  });

  test("venues are never deleted", async () => {
    await film("gone", 200);
    await cleanup(db(), { now: NOW, apply: true });
    expect(await db().select().from(venues)).toHaveLength(1);
  });

  test("seed screenings are never deleted", async () => {
    const f = await film("seeded", 0, "seed");
    await screening(f, 30, "seed");
    expect(await cleanup(db(), { now: NOW, apply: true })).toMatchObject({
      screenings: 0,
    });
  });

  test("a dry run reports without deleting", async () => {
    const f = await film("old", 200);
    await screening(f, 30);
    expect(await cleanup(db(), { now: NOW, apply: false })).toEqual({
      screenings: 1,
      films: 1,
      applied: false,
    });
    expect(await db().select().from(screenings)).toHaveLength(1);
    expect(await slugs()).toEqual(["old"]);
  });

  test("skipped when the clock is earlier than the last finished run", async () => {
    const f = await film("old", 200);
    await screening(f, 30);
    await db()
      .insert(ingestRuns)
      .values({
        source: "clusterflick",
        status: "succeeded",
        finishedAt: new Date(NOW.getTime() + DAY),
      });
    const report = await cleanup(db(), { now: NOW, apply: true });
    expect(report.skipped).toMatch(/clock/);
    expect(await db().select().from(screenings)).toHaveLength(1);
  });

  test("skipped, deleting nothing, above the per-run cap", async () => {
    const f = await film("busy", 0);
    // Generated in SQL: one INSERT with 20,001 rows of parameters would
    // exceed PostgreSQL's 65,535-parameter limit.
    await db().execute(sql`
      insert into screenings (venue_id, film_id, starts_at, source, source_ref)
      select ${venueId}, ${f}, ${ago(10).toISOString()}::timestamptz, 'clusterflick', 'bulk-' || n
      from generate_series(1, 20001) as n`);
    const report = await cleanup(db(), { now: NOW, apply: true });
    expect(report.skipped).toMatch(/cap/);
    expect(
      (
        await db()
          .select({ id: screenings.id })
          .from(screenings)
          .where(eq(screenings.filmId, f))
      ).length,
    ).toBe(20_001);
  });
});
