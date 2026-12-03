import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { closeDb, getDb } from "@/db/client";
import { films, screenings, venueSources, venues } from "@/db/schema";
import {
  cinemaChoices,
  type ListingFilters,
  parseListingFilters,
  reconcileSelections,
} from "@/domain/listing-filters";
import type { FilmListing } from "@/domain/listings";
import { londonLocalToUtc } from "@/domain/london-time";
import { resetDatabase } from "@/test/db";
import { eq } from "drizzle-orm";
import { browsingWindow, rangeEnd } from "@/domain/date-range";
import { getUpcomingScreenings } from "./film";
import { listFilmsShowing } from "./films";
import {
  getListingFilterOptions,
  getNextScreeningDate,
  getHiddenCinemas,
  getVenueDirectory,
  getWhatsOnPage,
  getVenueRegions,
  getWhatsOn,
} from "./whats-on";

// "Now" is noon on 10 Jan 2027 (GMT); most tests look at the next day.
const NOW = new Date("2027-01-10T12:00:00Z");
const TODAY = "2027-01-10";
const DAY = "2027-01-11";

type VenueSpec = {
  slug: string;
  name: string;
  area: string | null;
  neighbourhood: string | null;
  fresh?: boolean;
};
const VENUES: VenueSpec[] = [
  {
    slug: "central-one",
    name: "Central One",
    area: "central",
    neighbourhood: "Soho",
  },
  {
    slug: "central-two",
    name: "Central Two",
    area: "central",
    neighbourhood: "Holborn",
  },
  {
    slug: "northwest-one",
    name: "Northwest One",
    area: "north-west",
    neighbourhood: "Hampstead",
  },
  { slug: "west-one", name: "West One", area: "west", neighbourhood: "Ealing" },
  { slug: "nowhere", name: "Nowhere Cinema", area: null, neighbourhood: null },
  {
    slug: "stale-central",
    name: "Stale Central",
    area: "central",
    neighbourhood: "Soho",
    fresh: false,
  },
];

/** [venue, film, London time, formats] on DAY unless a date is given. */
const SCREENINGS: [string, string, string, string[], string?][] = [
  ["central-one", "dune", "13:00", ["imax"]],
  ["central-one", "dune", "19:00", []],
  ["central-one", "alien", "21:30", []],
  ["central-two", "dune", "14:00", []],
  ["central-two", "paddington", "10:00", []],
  ["northwest-one", "alien", "18:00", ["35mm"]],
  ["northwest-one", "dune", "20:00", ["imax"]],
  ["west-one", "paddington", "11:00", []],
  ["nowhere", "dune", "15:00", []],
  ["stale-central", "dune", "16:00", []],
  // Today: one already started, one still to come.
  ["central-one", "alien", "11:00", [], TODAY],
  ["central-one", "alien", "13:00", [], TODAY],
  // Summer (BST): 21:30 London is 20:30 UTC, so "late" must use London time.
  ["central-one", "dune", "21:30", [], "2027-07-01"],
  // 00:30 BST on 3 July is 23:30 UTC on 2 July: its London date is 3 July.
  ["west-one", "paddington", "00:30", [], "2027-07-03"],
];

async function seedFixture() {
  const db = getDb();
  const venueIds = new Map<string, number>();
  for (const v of VENUES) {
    const [row] = await db
      .insert(venues)
      .values({
        slug: v.slug,
        name: v.name,
        address: "London",
        area: v.area as never,
        neighbourhood: v.neighbourhood,
        origin: "ingest",
      })
      .returning({ id: venues.id });
    venueIds.set(v.slug, row.id);
    await db.insert(venueSources).values({
      venueId: row.id,
      source: "clusterflick",
      sourceRef: v.slug,
      lastCompleteSyncAt:
        v.fresh === false ? new Date(NOW.getTime() - 10 * 86_400_000) : NOW,
    });
  }
  const filmIds = new Map<string, number>();
  for (const [slug, title] of [
    ["dune", "Dune: Part Two"],
    ["alien", "Alien"],
    ["paddington", "Paddington 2"],
  ]) {
    const [row] = await db
      .insert(films)
      .values({ slug, title, identityKey: `title:${slug}`, origin: "ingest" })
      .returning({ id: films.id });
    filmIds.set(slug, row.id);
  }
  let n = 0;
  for (const [venue, film, time, formats, date] of SCREENINGS) {
    await db.insert(screenings).values({
      venueId: venueIds.get(venue)!,
      filmId: filmIds.get(film)!,
      startsAt: londonLocalToUtc(date ?? DAY, time),
      formats,
      source: "clusterflick",
      sourceRef: `s${++n}`,
    });
  }
}

const filters = (overrides: Partial<ListingFilters> = {}): ListingFilters => ({
  date: DAY,
  areas: [],
  cinemas: [],
  ...overrides,
});

/** "film@venue HH:MM" for every showtime, sorted: easy to compare. */
function flatten(listings: FilmListing[]): string[] {
  return listings
    .flatMap((l) =>
      l.venues.flatMap((v) =>
        v.showtimes.map(
          (s) =>
            `${l.film.slug}@${v.venue.slug} ${s.startsAt.toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" })}`,
        ),
      ),
    )
    .sort();
}
const venuesIn = (listings: FilmListing[]) =>
  [
    ...new Set(listings.flatMap((l) => l.venues.map((v) => v.venue.slug))),
  ].sort();

beforeEach(async () => {
  await resetDatabase();
  await seedFixture();
});
afterAll(closeDb);

describe("getWhatsOn: OR within a filter, AND between filters", () => {
  test("no filters: every visible screening (the stale venue is hidden)", async () => {
    const listings = await getWhatsOn(filters(), NOW);
    expect(flatten(listings)).toHaveLength(9);
    expect(venuesIn(listings)).not.toContain("stale-central");
  });

  test("one area (an old single-selection URL)", async () => {
    expect(
      venuesIn(await getWhatsOn(filters({ areas: ["central"] }), NOW)),
    ).toEqual(["central-one", "central-two"]);
  });

  test("several areas: OR", async () => {
    const listings = await getWhatsOn(
      filters({ areas: ["central", "north-west"] }),
      NOW,
    );
    expect(venuesIn(listings)).toEqual([
      "central-one",
      "central-two",
      "northwest-one",
    ]);
    expect(flatten(listings)).toHaveLength(7);
  });

  test("one cinema, and several cinemas: OR", async () => {
    expect(
      flatten(await getWhatsOn(filters({ cinemas: ["central-one"] }), NOW)),
    ).toHaveLength(3);
    const two = await getWhatsOn(
      filters({ cinemas: ["central-one", "west-one"] }),
      NOW,
    );
    expect(venuesIn(two)).toEqual(["central-one", "west-one"]);
    expect(flatten(two)).toHaveLength(4);
  });

  test("areas AND cinemas", async () => {
    expect(
      venuesIn(
        await getWhatsOn(
          filters({ areas: ["central"], cinemas: ["central-one"] }),
          NOW,
        ),
      ),
    ).toEqual(["central-one"]);
    // Unreconciled, a cinema outside the areas matches nothing (AND).
    expect(
      await getWhatsOn(
        filters({ areas: ["central"], cinemas: ["northwest-one"] }),
        NOW,
      ),
    ).toEqual([]);
  });

  test("areas AND format", async () => {
    expect(
      flatten(
        await getWhatsOn(
          filters({ areas: ["central", "north-west"], format: "imax" }),
          NOW,
        ),
      ),
    ).toEqual(["dune@central-one 13:00", "dune@northwest-one 20:00"]);
  });

  test("areas AND time of day (unchanged windows)", async () => {
    expect(
      flatten(
        await getWhatsOn(filters({ areas: ["central"], time: "evening" }), NOW),
      ),
    ).toEqual(["dune@central-one 19:00"]);
    expect(
      flatten(
        await getWhatsOn(filters({ areas: ["central"], time: "late" }), NOW),
      ),
    ).toEqual(["alien@central-one 21:30"]);
  });

  test("areas AND search (title or cinema name)", async () => {
    expect(
      flatten(
        await getWhatsOn(filters({ areas: ["north-west"], q: "dune" }), NOW),
      ),
    ).toEqual(["dune@northwest-one 20:00"]);
    expect(
      venuesIn(
        await getWhatsOn(
          filters({ areas: ["central"], q: "central two" }),
          NOW,
        ),
      ),
    ).toEqual(["central-two"]);
  });

  test("a venue without a region never matches an area", async () => {
    const listings = await getWhatsOn(
      filters({
        areas: [
          ...[
            "central",
            "north",
            "north-west",
            "east",
            "south-east",
            "south-west",
          ],
        ] as ListingFilters["areas"],
      }),
      NOW,
    );
    expect(venuesIn(listings)).not.toContain("nowhere");
  });

  test("freshness still applies to selected cinemas", async () => {
    expect(
      await getWhatsOn(filters({ cinemas: ["stale-central"] }), NOW),
    ).toEqual([]);
  });

  test("today: screenings that have started stay hidden", async () => {
    expect(flatten(await getWhatsOn(filters({ date: TODAY }), NOW))).toEqual([
      "alien@central-one 13:00",
    ]);
  });
});

describe("getWhatsOn: no duplicates, correct counts", () => {
  test("each film once, each cinema once per film, counts match the showtimes", async () => {
    const listings = await getWhatsOn(
      filters({ areas: ["central", "north-west", "west"] }),
      NOW,
    );
    const filmSlugs = listings.map((l) => l.film.slug);
    expect(new Set(filmSlugs).size).toBe(filmSlugs.length);
    for (const l of listings) {
      const venueSlugs = l.venues.map((v) => v.venue.slug);
      expect(new Set(venueSlugs).size, l.film.slug).toBe(venueSlugs.length);
      expect(l.showtimeCount, l.film.slug).toBe(
        l.venues.reduce((n, v) => n + v.showtimes.length, 0),
      );
      const ids = l.venues.flatMap((v) => v.showtimes.map((s) => s.id));
      expect(new Set(ids).size, l.film.slug).toBe(ids.length);
    }
    expect(listings.reduce((n, l) => n + l.showtimeCount, 0)).toBe(8);
  });

  test("venues carry their region and neighbourhood", async () => {
    const [listing] = await getWhatsOn(
      filters({ cinemas: ["northwest-one"], q: "alien" }),
      NOW,
    );
    expect(listing.venues[0].venue).toMatchObject({
      area: "north-west",
      neighbourhood: "Hampstead",
    });
  });
});

describe("getListingFilterOptions", () => {
  test("no areas selected: every cinema, sorted, with region, neighbourhood and screenings", async () => {
    const { cinemas } = await getListingFilterOptions(filters(), NOW);
    expect(cinemas.map((c) => c.name)).toEqual([
      "Central One",
      "Central Two",
      "Northwest One",
      "Nowhere Cinema",
      "Stale Central",
      "West One",
    ]);
    expect(cinemas.find((c) => c.slug === "northwest-one")).toEqual({
      slug: "northwest-one",
      name: "Northwest One",
      region: "north-west",
      neighbourhood: "Hampstead",
      hasScreenings: true,
    });
    expect(cinemas.find((c) => c.slug === "stale-central")?.hasScreenings).toBe(
      false,
    );
    expect(cinemas.find((c) => c.slug === "nowhere")?.region).toBeNull();
  });

  test("cinema choices are limited to the selected areas (cinemaChoices on the options)", async () => {
    const options = await getListingFilterOptions(
      filters({ areas: ["north-west"] }),
      NOW,
    );
    expect(options.cinemas).toHaveLength(6); // every cinema comes back...
    // ...and the filter offers those in the areas with screenings:
    expect(
      cinemaChoices(options.cinemas, ["north-west"], []).map((c) => c.slug),
    ).toEqual(["northwest-one"]);
    expect(
      cinemaChoices(options.cinemas, ["central", "west"], []).map(
        (c) => c.slug,
      ),
    ).toEqual(["central-one", "central-two", "west-one"]);
  });

  test("selected cinemas are always offered", async () => {
    const options = await getListingFilterOptions(filters(), NOW);
    expect(
      cinemaChoices(
        options.cinemas,
        ["north-west"],
        ["west-one", "stale-central"],
      ).map((c) => c.slug),
    ).toEqual(["northwest-one", "stale-central", "west-one"]);
  });

  test("areas: every region, in order, with whether it has screenings", async () => {
    const { areas } = await getListingFilterOptions(filters(), NOW);
    expect(areas.map((a) => a.id)).toEqual([
      "central",
      "north",
      "north-west",
      "east",
      "south-east",
      "south-west",
      "west",
    ]);
    expect(areas.filter((a) => a.hasScreenings).map((a) => a.id)).toEqual([
      "central",
      "north-west",
      "west",
    ]);
  });

  test("formats on the day, plus the selected one", async () => {
    expect(
      (await getListingFilterOptions(filters(), NOW)).formats.map((f) => f.id),
    ).toEqual(["35mm", "imax"]);
    expect(
      (
        await getListingFilterOptions(filters({ format: "70mm" }), NOW)
      ).formats.map((f) => f.id),
    ).toEqual(["35mm", "70mm", "imax"]);
  });

  test("not narrowed by time, format or search", async () => {
    const narrowed = await getListingFilterOptions(
      filters({ time: "morning", format: "imax", q: "zzz" }),
      NOW,
    );
    expect(narrowed.cinemas.filter((c) => c.hasScreenings)).toHaveLength(5); // all but the stale one
  });

  test("a day with no window (in the past): nothing has screenings", async () => {
    const past = await getListingFilterOptions(
      filters({ date: "2027-01-09" }),
      NOW,
    );
    expect(past.cinemas.some((c) => c.hasScreenings)).toBe(false);
    expect(past.formats).toEqual([]);
  });
});

describe("from URL to results", () => {
  test("venue regions for reconciling (unknown stored values count as none)", async () => {
    const regions = await getVenueRegions();
    expect(regions.get("northwest-one")).toBe("north-west");
    expect(regions.get("nowhere")).toBeNull();
    expect(regions.has("no-such-cinema")).toBe(false);
  });

  test("an old URL with an incompatible cinema: the cinema is dropped, the area kept", async () => {
    const raw = { date: DAY, area: "central", cinema: "northwest-one" };
    const { filters: reconciled, droppedCinemas } = reconcileSelections(
      parseListingFilters(raw, TODAY),
      await getVenueRegions(),
    );
    expect(droppedCinemas).toEqual(["northwest-one"]);
    expect(venuesIn(await getWhatsOn(reconciled, NOW))).toEqual([
      "central-one",
      "central-two",
    ]);
  });

  test("repeated parameters from a URL reach the query", async () => {
    const parsed = parseListingFilters(
      {
        date: DAY,
        area: ["west", "north-west"],
        cinema: ["west-one", "northwest-one", "west-one"],
      },
      TODAY,
    );
    const { filters: reconciled } = reconcileSelections(
      parsed,
      await getVenueRegions(),
    );
    expect(venuesIn(await getWhatsOn(reconciled, NOW))).toEqual([
      "northwest-one",
      "west-one",
    ]);
  });
});

describe("getUpcomingScreenings with film page filters", () => {
  async function duneId(): Promise<number> {
    const [row] = await getDb()
      .select({ id: films.id })
      .from(films)
      .where(eq(films.slug, "dune"));
    return row.id;
  }
  /** "venue YYYY-MM-DD HH:MM" for every showtime (London time), sorted. */
  const shown = (days: Awaited<ReturnType<typeof getUpcomingScreenings>>) =>
    days
      .flatMap((d) =>
        d.venues.flatMap((v) =>
          v.showtimes.map(
            (s) =>
              `${v.venue.slug} ${d.date} ${s.startsAt.toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" })}`,
          ),
        ),
      )
      .sort();

  test("no filters: every upcoming, fresh screening on every day", async () => {
    expect(shown(await getUpcomingScreenings(await duneId(), NOW))).toEqual([
      "central-one 2027-01-11 13:00",
      "central-one 2027-01-11 19:00",
      "central-one 2027-07-01 21:30",
      "central-two 2027-01-11 14:00",
      "northwest-one 2027-01-11 20:00",
      "nowhere 2027-01-11 15:00",
    ]);
  });

  test("areas OR, cinemas OR, AND between them", async () => {
    const id = await duneId();
    expect(
      shown(
        await getUpcomingScreenings(id, NOW, {
          areas: ["north-west", "west"],
          cinemas: [],
        }),
      ),
    ).toEqual(["northwest-one 2027-01-11 20:00"]);
    expect(
      shown(
        await getUpcomingScreenings(id, NOW, {
          areas: ["central"],
          cinemas: ["central-two", "northwest-one"],
        }),
      ),
    ).toEqual(["central-two 2027-01-11 14:00"]);
  });

  test("time of day uses London hours, in GMT and in BST", async () => {
    const id = await duneId();
    const at = (time: "morning" | "afternoon" | "evening" | "late") =>
      getUpcomingScreenings(id, NOW, { areas: [], cinemas: [], time });
    expect(shown(await at("afternoon"))).toEqual([
      "central-one 2027-01-11 13:00",
      "central-two 2027-01-11 14:00",
      "nowhere 2027-01-11 15:00",
    ]);
    expect(shown(await at("evening"))).toEqual([
      "central-one 2027-01-11 19:00",
      "northwest-one 2027-01-11 20:00",
    ]);
    // 21:30 BST is 20:30 UTC: late, not evening.
    expect(shown(await at("late"))).toEqual(["central-one 2027-07-01 21:30"]);
    expect(shown(await at("morning"))).toEqual([]);
  });

  test("format, combined with the others", async () => {
    expect(
      shown(
        await getUpcomingScreenings(await duneId(), NOW, {
          areas: ["central"],
          cinemas: [],
          format: "imax",
        }),
      ),
    ).toEqual(["central-one 2027-01-11 13:00"]);
  });
});

describe("getVenueDirectory", () => {
  test("every venue's name and region (unknown values count as none)", async () => {
    const directory = await getVenueDirectory();
    expect(directory.get("northwest-one")).toEqual({
      name: "Northwest One",
      region: "north-west",
    });
    expect(directory.get("nowhere")).toEqual({
      name: "Nowhere Cinema",
      region: null,
    });
    expect(directory.size).toBe(VENUES.length);
  });
});

describe("next screenings within the browsing window (London dates)", () => {
  /** The end of the window that starts on `first` (7 London days). */
  const until = (first: string) => rangeEnd(browsingWindow(first));
  const next = (overrides: Partial<ListingFilters>, end = until(TODAY)) =>
    getNextScreeningDate(filters({ date: TODAY, ...overrides }), NOW, end);

  test("the next later date in the window, and nothing beyond it", async () => {
    expect(await next({})).toBe(DAY);
    // After 11 Jan, the next screenings are in July: outside the window.
    expect(await next({ date: DAY })).toBeNull();
    // With a window that reaches July, they're offered.
    expect(await next({ date: DAY }, until("2027-06-30"))).toBe("2027-07-01");
  });

  test("the window ends at London midnight: 00:30 BST the day after is out", async () => {
    // 00:30 BST on 3 July (23:30 UTC on 2 July) belongs to 3 July.
    expect(londonLocalToUtc("2027-07-03", "00:30").toISOString()).toBe(
      "2027-07-02T23:30:00.000Z",
    );
    const after1July = { date: "2027-07-01", areas: ["west" as const] };
    // A window ending on 2 July (26 Jun – 2 Jul) excludes it...
    expect(await next(after1July, until("2027-06-26"))).toBeNull();
    // ...one ending on 3 July includes it.
    expect(await next(after1July, until("2027-06-27"))).toBe("2027-07-03");
  });

  test("it applies the same filters as the listings", async () => {
    expect(await next({ cinemas: ["northwest-one"] })).toBe(DAY);
    expect(await next({ date: DAY, cinemas: ["northwest-one"] })).toBeNull();
    expect(await next({ q: "alien" })).toBe(DAY);
    expect(await next({ q: "nothing like this" })).toBeNull();
    expect(await next({ format: "35mm" })).toBe(DAY);
    expect(await next({ areas: ["west"] })).toBe(DAY);
    // A stale venue's screenings are hidden, so they're never "next".
    expect(await next({ cinemas: ["stale-central"] })).toBeNull();
  });

  test("time of day uses London hours across clock changes", async () => {
    const summer = until("2027-06-30");
    const at = (time: "morning" | "evening" | "late") =>
      next({ date: DAY, time }, summer);
    // 21:30 BST (20:30 UTC) is late, not evening; 00:30 BST is morning.
    expect(await at("late")).toBe("2027-07-01");
    expect(await at("evening")).toBeNull();
    expect(await at("morning")).toBe("2027-07-03");
  });
});

describe("film pages and the films list stop at the window's end", () => {
  test("screenings beyond the window are stored but not listed", async () => {
    const [dune] = await getDb()
      .select({ id: films.id })
      .from(films)
      .where(eq(films.slug, "dune"));
    const end = rangeEnd(browsingWindow(TODAY));
    const days = await getUpcomingScreenings(
      dune.id,
      NOW,
      { areas: [], cinemas: [] },
      end,
    );
    expect(days.map((d) => d.date)).toEqual([DAY]); // not 2027-07-01
    expect(
      (await getUpcomingScreenings(dune.id, NOW)).map((d) => d.date),
    ).toEqual([DAY, "2027-07-01"]);

    const titles = async (until?: Date) =>
      (await listFilmsShowing({}, NOW, until)).map((f) => f.film.slug).sort();
    expect(await titles(end)).toEqual(["alien", "dune", "paddington"]);
    // Paddington's 11 Jan screenings are in the window anyway; with a
    // window that has passed them, only July remains.
    expect(
      (await listFilmsShowing({}, new Date("2027-06-30T12:00:00Z"), end))
        .length,
    ).toBe(0);
  });
});

describe("What's on, paginated (Stage 7)", () => {
  /** Adds a fresh venue (ingested, synced now) and returns its id. */
  async function addVenue(slug: string, name: string, area = "central") {
    const [row] = await getDb()
      .insert(venues)
      .values({
        slug,
        name,
        address: "London",
        area: area as never,
        origin: "ingest",
      })
      .returning({ id: venues.id });
    await getDb().insert(venueSources).values({
      venueId: row.id,
      source: "clusterflick",
      sourceRef: slug,
      lastCompleteSyncAt: NOW,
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
  let extra = 0;
  async function addScreening(filmId: number, venueId: number, time: string) {
    await getDb()
      .insert(screenings)
      .values({
        venueId,
        filmId,
        startsAt: londonLocalToUtc(DAY, time),
        formats: [],
        source: "clusterflick",
        sourceRef: `extra-${++extra}`,
      });
  }
  async function idOf(slug: string) {
    const [row] = await getDb()
      .select({ id: films.id })
      .from(films)
      .where(eq(films.slug, slug));
    return row.id;
  }
  const names = (venuesShown: { venue: { name: string } }[]) =>
    venuesShown.map((v) => v.venue.name);

  test("totals and order: matching screenings, then title; stale venues excluded", async () => {
    const result = await getWhatsOnPage(filters(), NOW);
    // Dune 5 (the stale venue's 16:00 doesn't count), Alien 2, Paddington 2.
    expect(result.totals).toEqual({ films: 3, showtimes: 9 });
    expect(result.films.map((f) => [f.film.slug, f.showtimeCount])).toEqual([
      ["dune", 5],
      ["alien", 2],
      ["paddington", 2],
    ]);
    expect(result.pageCount).toBe(1);
    // Cinemas: most screenings, then name.
    expect(names(result.films[0].venues)).toEqual([
      "Central One",
      "Central Two",
      "Northwest One",
      "Nowhere Cinema",
    ]);
    expect(result.films[0].hiddenCinemas).toBe(0);
  });

  test("counts and order follow the filters", async () => {
    const evening = await getWhatsOnPage(filters({ time: "evening" }), NOW);
    expect(evening.totals).toEqual({ films: 2, showtimes: 3 });
    expect(evening.films.map((f) => [f.film.slug, f.showtimeCount])).toEqual([
      ["dune", 2],
      ["alien", 1],
    ]);
    const imax = await getWhatsOnPage(filters({ format: "imax" }), NOW);
    expect(imax.totals).toEqual({ films: 1, showtimes: 2 });
    const west = await getWhatsOnPage(filters({ areas: ["west"] }), NOW);
    expect(west.films.map((f) => f.film.slug)).toEqual(["paddington"]);
  });

  test("at most 6 cinemas per card, the rest counted and loadable in the same order", async () => {
    const dune = await idOf("dune");
    for (let i = 1; i <= 7; i++) {
      await addScreening(
        dune,
        await addVenue(`extra-${i}`, `Extra ${i}`),
        "18:30",
      );
    }
    // A second screening makes Extra 7 rank right after Central One.
    await addScreening(dune, await venueId("extra-7"), "21:15");

    const result = await getWhatsOnPage(filters({ areas: ["central"] }), NOW);
    const card = result.films.find((f) => f.film.slug === "dune")!;
    // Every matching screening in Central: Central One 2, Central Two 1,
    // the extras 8 (Northwest One is outside the area).
    expect(card.showtimeCount).toBe(11);
    expect(names(card.venues)).toEqual([
      "Central One",
      "Extra 7",
      "Central Two",
      "Extra 1",
      "Extra 2",
      "Extra 3",
    ]);
    expect(card.hiddenCinemas).toBe(3);
    const hidden = await getHiddenCinemas(
      filters({ areas: ["central"] }),
      "dune",
      NOW,
    );
    expect(names(hidden)).toEqual(["Extra 4", "Extra 5", "Extra 6"]);
    // The totals don't depend on what's shown.
    expect(result.totals.showtimes).toBe(11 + 1 + 1); // + Alien, Paddington
  });

  test("explicitly selected cinemas are all shown, without the limit", async () => {
    const dune = await idOf("dune");
    const slugs: string[] = [];
    for (let i = 1; i <= 8; i++) {
      slugs.push(`extra-${i}`);
      await addScreening(
        dune,
        await addVenue(`extra-${i}`, `Extra ${i}`),
        "18:30",
      );
    }
    const selected = filters({ cinemas: [...slugs, "central-one"].sort() });
    const card = (await getWhatsOnPage(selected, NOW)).films[0];
    expect(card.venues).toHaveLength(9);
    expect(card.hiddenCinemas).toBe(0);
    expect(await getHiddenCinemas(selected, "dune", NOW)).toEqual([]);
  });

  test("pages are stable: 20 per page, no film twice, none missing", async () => {
    const venue = await venueId("central-one");
    for (let i = 1; i <= 23; i++) {
      const id = await addFilm(
        `extra-film-${i}`,
        `Extra Film ${String(i).padStart(2, "0")}`,
      );
      await addScreening(id, venue, "12:00");
    }
    const page1 = await getWhatsOnPage(filters(), NOW);
    const page2 = await getWhatsOnPage(filters({ page: 2 }), NOW);
    expect(page1.totals.films).toBe(26);
    expect(page1.pageCount).toBe(2);
    expect(page1.films).toHaveLength(20);
    expect(page2.films).toHaveLength(6);
    const all = [...page1.films, ...page2.films].map((f) => f.film.slug);
    expect(new Set(all).size).toBe(26);
    // Ties (1 screening each) are ordered by title, across the page break.
    const ones = all.filter((s) => s.startsWith("extra-film-"));
    expect(ones).toEqual(
      Array.from({ length: 23 }, (_, i) => `extra-film-${i + 1}`),
    );
    // Same request, same pages.
    expect(
      (await getWhatsOnPage(filters({ page: 2 }), NOW)).films.map(
        (f) => f.film.slug,
      ),
    ).toEqual(page2.films.map((f) => f.film.slug));
    // Past the last page: no films (the page redirects to page 1).
    expect((await getWhatsOnPage(filters({ page: 3 }), NOW)).films).toEqual([]);
  });
});

async function venueId(slug: string): Promise<number> {
  const [row] = await getDb()
    .select({ id: venues.id })
    .from(venues)
    .where(eq(venues.slug, slug));
  return row.id;
}
