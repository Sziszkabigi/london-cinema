import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { closeDb, getDb } from "@/db/client";
import { films, screenings, venueSources, venues } from "@/db/schema";
import { browsingWindow, rangeEnd } from "@/domain/date-range";
import { londonDateOf, londonLocalToUtc } from "@/domain/london-time";
import { resetDatabase } from "@/test/db";
import { getFilmsListPage } from "./films";

// "Now" is noon on Sunday 10 Jan 2027 (GMT). The window is 10–16 Jan and
// ends at London midnight after 16 Jan.
const NOW = new Date("2027-01-10T12:00:00Z");
const TODAY = "2027-01-10";
const TOMORROW = "2027-01-11";
const LAST_DAY = "2027-01-16";
const DAY_AFTER = "2027-01-17";
const until = (now: Date) => rangeEnd(browsingWindow(londonDateOf(now)));
const UNTIL = until(NOW);

/** Adds a venue whose listings last synced completely at `syncedAt`. */
async function addVenue(
  slug: string,
  name = slug,
  {
    syncedAt = NOW,
    source = "clusterflick",
  }: { syncedAt?: Date | null; source?: string } = {},
) {
  const [row] = await getDb()
    .insert(venues)
    .values({
      slug,
      name,
      address: "London",
      area: "central",
      origin: source === "seed" ? "seed" : "ingest",
    })
    .returning({ id: venues.id });
  await getDb().insert(venueSources).values({
    venueId: row.id,
    source,
    sourceRef: slug,
    lastCompleteSyncAt: syncedAt,
  });
  return row.id;
}

async function addFilm(slug: string, title: string) {
  const [row] = await getDb()
    .insert(films)
    .values({ slug, title, identityKey: `title:${slug}`, origin: "ingest" })
    .returning({ id: films.id });
  return row.id;
}

let n = 0;
async function addScreening(
  filmId: number,
  venueId: number,
  date: string,
  time: string,
  source = "clusterflick",
) {
  await getDb()
    .insert(screenings)
    .values({
      venueId,
      filmId,
      startsAt: londonLocalToUtc(date, time),
      formats: [],
      source,
      sourceRef: `s${++n}`,
    });
}

const slugs = (page: { films: { film: { slug: string } }[] }) =>
  page.films.map((f) => f.film.slug);
const list = (q?: string, page?: number, now = NOW) =>
  getFilmsListPage({ q, page }, now, until(now));

beforeEach(resetDatabase);
afterAll(closeDb);

describe("getFilmsListPage: 48 per page, by title (Stage 9)", () => {
  test("pages of 48, in title order, every film exactly once, stable", async () => {
    const venue = await addVenue("central");
    // 100 films, stored in a shuffled order so ids don't follow titles.
    const numbers = Array.from({ length: 100 }, (_, i) => i + 1);
    const shuffled = numbers.map((_, i) => numbers[(i * 37) % 100]);
    expect(new Set(shuffled).size).toBe(100);
    for (const k of shuffled) {
      const id = await addFilm(`reel-${k}`, `Reel ${k}`);
      await addScreening(id, venue, TOMORROW, "19:00");
    }

    const [one, two, three, four] = await Promise.all(
      [1, 2, 3, 4].map((page) => list(undefined, page)),
    );
    for (const result of [one, two, three, four]) {
      expect(result.total).toBe(100);
      expect(result.pageCount).toBe(3);
    }
    expect([one.page, two.page, three.page, four.page]).toEqual([1, 2, 3, 4]);
    expect([one, two, three, four].map((p) => p.films.length)).toEqual([
      48, 48, 4, 0,
    ]);
    // Numeric order: Reel 1, Reel 2, ... Reel 100 ("Reel 10" after "Reel 9").
    const all = [...slugs(one), ...slugs(two), ...slugs(three)];
    expect(all).toEqual(numbers.map((k) => `reel-${k}`));
    expect(slugs(one).at(-1)).toBe("reel-48");
    expect(slugs(two)[0]).toBe("reel-49");
    // The same pages on every request.
    expect(slugs(await list(undefined, 2))).toEqual(slugs(two));
    // No page parameter: page 1.
    expect(slugs(await getFilmsListPage({}, NOW, UNTIL))).toEqual(slugs(one));
  });

  test("articles, accents and identical titles: title, then full title, then id", async () => {
    const venue = await addVenue("central");
    for (const [slug, title] of [
      ["zodiac", "Zodiac"],
      ["twin-z", "Twin Film"], // stored first: the lower id
      ["the-abyss", "The Abyss"],
      ["amelie-accent", "Amélie"],
      ["twin-a", "Twin Film"],
      ["amelie-plain", "Amelie"],
      ["alien", "alien"],
    ]) {
      await addScreening(await addFilm(slug, title), venue, TOMORROW, "19:00");
    }
    expect(slugs(await list())).toEqual([
      "the-abyss",
      "alien",
      "amelie-accent",
      "amelie-plain",
      "twin-z",
      "twin-a",
      "zodiac",
    ]);
  });

  test("an empty result: no films, one page", async () => {
    expect(await list()).toEqual({
      films: [],
      total: 0,
      page: 1,
      pageCount: 1,
    });
  });
});

describe("getFilmsListPage: title search", () => {
  test("title only (not the cinema's name), case-insensitive, with % and _ taken literally", async () => {
    const duneCinema = await addVenue("dune-cinema", "Dune Cinema");
    for (const [slug, title] of [
      ["dune", "Dune"],
      ["dune-two", "Dune: Part Two"],
      ["alien", "Alien"],
      ["wolf", "100% Wolf"],
      ["rooms", "1000 Rooms"],
      ["under", "Under_score"],
      ["barcs", "Barcs Night"],
    ]) {
      await addScreening(
        await addFilm(slug, title),
        duneCinema,
        TOMORROW,
        "19:00",
      );
    }
    const found = async (q: string) => {
      const result = await list(q);
      expect(result.total).toBe(result.films.length);
      return slugs(result);
    };
    // "Alien" is at Dune Cinema, but the search is title-only.
    expect(await found("dune")).toEqual(["dune", "dune-two"]);
    expect(await found("DUNE: part")).toEqual(["dune-two"]);
    expect(await found("100%")).toEqual(["wolf"]);
    expect(await found("r_s")).toEqual(["under"]);
    expect(await found("nothing like this")).toEqual([]);
  });

  test("a search has its own pages", async () => {
    const venue = await addVenue("central");
    for (let k = 1; k <= 60; k++) {
      const id = await addFilm(`match-${k}`, `Match ${k}`);
      await addScreening(id, venue, TOMORROW, "19:00");
      await addScreening(
        await addFilm(`other-${k}`, `Other ${k}`),
        venue,
        TOMORROW,
        "19:00",
      );
    }
    const one = await list("match");
    const two = await list("match", 2);
    expect([one.total, one.pageCount, one.films.length]).toEqual([60, 2, 48]);
    expect(two.films.length).toBe(12);
    expect(slugs(two).at(-1)).toBe("match-60");
    expect(
      [...slugs(one), ...slugs(two)].every((s) => s.startsWith("match-")),
    ).toBe(true);
    expect((await list()).total).toBe(120);
  });
});

describe("getFilmsListPage: the seven-day window, from now", () => {
  test("the window's end instant: London midnight after its last day", () => {
    expect(UNTIL.toISOString()).toBe(`${DAY_AFTER}T00:00:00.000Z`);
    // In summer (BST), London midnight is 23:00 UTC the evening before.
    expect(until(new Date("2027-07-01T12:00:00Z")).toISOString()).toBe(
      "2027-07-07T23:00:00.000Z",
    );
  });

  test("today's started screenings and screenings beyond the window don't count", async () => {
    const venue = await addVenue("central", "Central");
    const add = async (slug: string, date: string, time: string) =>
      addScreening(await addFilm(slug, slug), venue, date, time);
    await add("started-today", TODAY, "11:00");
    await add("later-today", TODAY, "13:00");
    await add("last-day-late", LAST_DAY, "23:59");
    await add("day-after", DAY_AFTER, "00:00");
    await add("far-ahead", "2027-11-06", "19:00");

    const result = await list();
    expect(slugs(result).sort()).toEqual(["last-day-late", "later-today"]);
    const next = Object.fromEntries(
      result.films.map((f) => [f.film.slug, f.next.startsAt.toISOString()]),
    );
    expect(next).toEqual({
      "later-today": "2027-01-10T13:00:00.000Z",
      "last-day-late": "2027-01-16T23:59:00.000Z",
    });
    // A search finds only what's in the window, too.
    expect((await list("day-after")).total).toBe(0);
    expect((await list("far-ahead")).total).toBe(0);
  });

  test("in BST: 23:30 on the last day is in, 00:30 the day after is out", async () => {
    const summerNow = new Date("2027-07-01T12:00:00Z");
    const venue = await addVenue("central", "Central", { syncedAt: summerNow });
    const late = await addFilm("late", "Late");
    const after = await addFilm("after", "After");
    await addScreening(late, venue, "2027-07-07", "23:30");
    // 00:30 BST on 8 July is 23:30 UTC on 7 July: still 8 July in London.
    await addScreening(after, venue, "2027-07-08", "00:30");
    const result = await list(undefined, 1, summerNow);
    expect(slugs(result)).toEqual(["late"]);
    expect(result.films[0].next.startsAt.toISOString()).toBe(
      "2027-07-07T22:30:00.000Z",
    );
  });

  test("cinema counts and the next screening use only visible screenings in the window", async () => {
    const a = await addVenue("a", "Cinema A");
    const b = await addVenue("b", "Cinema B");
    const c = await addVenue("c", "Cinema C");
    const stale = await addVenue("stale", "Stale Cinema", {
      syncedAt: new Date(NOW.getTime() - 10 * 86_400_000),
    });
    const seed = await addVenue("seed", "Seed Cinema", {
      syncedAt: null, // the seed is exempt from the freshness rule
      source: "seed",
    });
    const film = await addFilm("film", "Film");
    await addScreening(film, c, TODAY, "11:00"); // started
    await addScreening(film, stale, TOMORROW, "10:00"); // stale venue
    await addScreening(film, b, TOMORROW, "18:00");
    await addScreening(film, a, "2027-01-12", "18:00");
    await addScreening(film, a, "2027-01-13", "18:00");
    await addScreening(film, c, DAY_AFTER, "12:00"); // beyond the window
    const onlyStale = await addFilm("only-stale", "Only Stale");
    await addScreening(onlyStale, stale, TOMORROW, "19:00");
    const seedFilm = await addFilm("seed-film", "Seed Film");
    await addScreening(seedFilm, seed, TOMORROW, "19:00", "seed");

    const result = await list();
    expect(
      result.films.map((f) => [
        f.film.slug,
        f.cinemaCount,
        f.next.venueName,
        f.next.startsAt.toISOString(),
      ]),
    ).toEqual([
      ["film", 2, "Cinema B", "2027-01-11T18:00:00.000Z"],
      ["seed-film", 1, "Seed Cinema", "2027-01-11T19:00:00.000Z"],
    ]);
    expect(result.total).toBe(2);
  });

  test("two next screenings at the same time: the same one every time", async () => {
    const x = await addVenue("x", "Cinema X");
    const y = await addVenue("y", "Cinema Y");
    const film = await addFilm("film", "Film");
    await addScreening(film, y, TOMORROW, "19:00"); // stored first
    await addScreening(film, x, TOMORROW, "19:00");
    for (let i = 0; i < 3; i++) {
      expect((await list()).films[0].next.venueName).toBe("Cinema Y");
    }
  });
});
