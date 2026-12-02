import { describe, expect, test } from "vitest";
import {
  activeFilterCount,
  all,
  cinemaChoices,
  cinemasWithinAreas,
  clearAllFilters,
  clearAreas,
  clearCinemas,
  hasActiveListingFilters,
  type ListingFilters,
  listingFiltersHref,
  matchesCinemaSearch,
  MAX_SELECTED_CINEMAS,
  normaliseAreas,
  normaliseCinemas,
  parseListingFilters,
  parsePage,
  reconcileSelections,
  selectionSummary,
  toggleArea,
  toggleCinema,
} from "./listing-filters";
import { REGION_IDS, type RegionId } from "./regions";

const TODAY = "2026-12-02";
const base: ListingFilters = { date: TODAY, areas: [], cinemas: [] };
const parse = (query: string) =>
  parseListingFilters(
    Object.fromEntries(
      [...new URLSearchParams(query).keys()].map((k) => [
        k,
        new URLSearchParams(query).getAll(k),
      ]),
    ),
    TODAY,
  );

describe("parsing", () => {
  test("no parameters: today, all areas, all cinemas", () => {
    expect(parseListingFilters({}, TODAY)).toEqual(base);
  });

  test("repeated parameters select several areas and cinemas", () => {
    expect(
      parse(
        "area=north&area=north-west&cinema=vue-harrow&cinema=odeon-swiss-cottage",
      ),
    ).toEqual({
      ...base,
      areas: ["north", "north-west"],
      cinemas: ["odeon-swiss-cottage", "vue-harrow"], // sorted
    });
  });

  test("old single-selection URLs keep working", () => {
    expect(parse("area=north")).toMatchObject({ areas: ["north"] });
    expect(parse("cinema=vue-islington")).toMatchObject({
      cinemas: ["vue-islington"],
    });
    // Next.js hands a single value as a string, not an array.
    expect(
      parseListingFilters({ area: "west", cinema: "vue-westfield" }, TODAY),
    ).toMatchObject({
      areas: ["west"],
      cinemas: ["vue-westfield"],
    });
  });

  test("invalid values are dropped, never thrown", () => {
    expect(
      parse(
        "area=mars&area=north&cinema=..%2Fetc&cinema=%3Cscript%3E&cinema=vue-harrow&cinema=A-B",
      ),
    ).toEqual({ ...base, areas: ["north"], cinemas: ["vue-harrow"] });
  });

  test("duplicates are removed", () => {
    expect(parse("area=north&area=north&cinema=x&cinema=x")).toMatchObject({
      areas: ["north"],
      cinemas: ["x"],
    });
  });

  test("areas follow the fixed region order, whatever the URL order", () => {
    expect(parse("area=west&area=central&area=east").areas).toEqual([
      "central",
      "east",
      "west",
    ]);
  });

  test("all 7 areas selected means all areas (unrestricted)", () => {
    expect(parse(REGION_IDS.map((a) => `area=${a}`).join("&")).areas).toEqual(
      [],
    );
  });

  test(`at most ${MAX_SELECTED_CINEMAS} cinemas: the first ${MAX_SELECTED_CINEMAS} in URL order are kept`, () => {
    const slugs = Array.from(
      { length: 25 },
      (_, i) => `cinema-${String(i).padStart(2, "0")}`,
    );
    const filters = parse(slugs.map((s) => `cinema=${s}`).join("&"));
    expect(filters.cinemas).toHaveLength(MAX_SELECTED_CINEMAS);
    expect(filters.cinemas).toEqual(slugs.slice(0, 20).sort());
  });

  test("time and format: single value, first wins, invalid dropped (as before)", () => {
    expect(parse("time=evening&format=imax")).toMatchObject({
      time: "evening",
      format: "imax",
    });
    expect(
      parse("time=evening&time=late&format=35mm&format=imax"),
    ).toMatchObject({
      time: "evening",
      format: "35mm",
    });
    const invalid = parse("time=never&format=%3Cx%3E");
    expect(invalid.time).toBeUndefined();
    expect(invalid.format).toBeUndefined();
  });

  test("a full, valid set (the old single-selection URL shape)", () => {
    expect(
      parseListingFilters(
        {
          date: "2026-12-03",
          q: "dune",
          cinema: "vue-islington",
          area: "north-west",
          format: "imax",
          time: "evening",
        },
        TODAY,
      ),
    ).toEqual({
      date: "2026-12-03",
      q: "dune",
      areas: ["north-west"],
      cinemas: ["vue-islington"],
      format: "imax",
      time: "evening",
    });
  });

  test("over-long slugs (101 characters) are dropped", () => {
    expect(
      parseListingFilters({ cinema: "a".repeat(101) }, TODAY).cinemas,
    ).toEqual([]);
  });

  test("date and search are parsed as before", () => {
    expect(
      parse("date=2026-12-05&q=%20%20the%20%20godfather%20"),
    ).toMatchObject({
      date: "2026-12-05",
      q: "the godfather",
    });
    expect(parse("date=2026-02-30").date).toBe(TODAY);
  });

  test.each([
    ["2", 2],
    ["10000", 10000],
    ["1", undefined],
    ["0", undefined],
    ["-2", undefined],
    ["2.5", undefined],
    ["abc", undefined],
    ["10001", undefined],
    ["999999", undefined],
    [undefined, undefined],
  ])("page %s → %s", (value, expected) => {
    expect(parsePage(value)).toBe(expected);
  });

  test("all() turns any parameter shape into a list", () => {
    expect(all(undefined)).toEqual([]);
    expect(all("a")).toEqual(["a"]);
    expect(all(["a", "b"])).toEqual(["a", "b"]);
  });
});

describe("canonical URLs", () => {
  test("no filters: the bare path", () => {
    expect(listingFiltersHref(base, TODAY)).toBe("/");
    expect(listingFiltersHref(base, TODAY, "/films/alien-348")).toBe(
      "/films/alien-348",
    );
  });

  test("a fixed parameter order with repeated areas and cinemas", () => {
    expect(
      listingFiltersHref(
        {
          date: "2026-12-05",
          q: "dune",
          areas: ["north-west", "north"],
          cinemas: ["vue-harrow", "odeon-swiss-cottage"],
          format: "imax",
          time: "evening",
          page: 2,
        },
        TODAY,
      ),
    ).toBe(
      "/?date=2026-12-05&q=dune&area=north&area=north-west&cinema=odeon-swiss-cottage&cinema=vue-harrow&format=imax&time=evening&page=2",
    );
  });

  test("hand-built filters are normalised too (duplicates, order, caps, all areas)", () => {
    expect(
      listingFiltersHref(
        { ...base, areas: [...REGION_IDS], cinemas: ["b", "a", "a"], page: 1 },
        TODAY,
      ),
    ).toBe("/?cinema=a&cinema=b");
  });

  test("parse → href → parse is stable (one URL per combination)", () => {
    for (const query of [
      "",
      "area=west&area=central",
      "cinema=z&cinema=a&area=north",
      "date=2026-12-05&q=dune&format=imax&time=late&page=3",
      "area=north&area=north&cinema=x&cinema=x&page=1",
    ]) {
      const once = parse(query);
      const href = listingFiltersHref(once, TODAY);
      const twice = parse(href.split("?")[1] ?? "");
      expect(twice, query).toEqual(once);
      expect(listingFiltersHref(twice, TODAY), query).toBe(href);
    }
  });

  test("single-selection URLs mean exactly what they meant before", () => {
    expect(parse("area=north")).toEqual({ ...base, areas: ["north"] });
    expect(parse("cinema=vue-islington")).toEqual({
      ...base,
      cinemas: ["vue-islington"],
    });
  });

  test("the canonical order follows the filter order (area before cinema)", () => {
    // Old links had cinema first; in either order they parse the same.
    const oldOrder = parse("cinema=vue-islington&area=central");
    expect(oldOrder).toEqual(parse("area=central&cinema=vue-islington"));
    expect(listingFiltersHref(oldOrder, TODAY)).toBe(
      "/?area=central&cinema=vue-islington",
    );
  });
});

describe("reconciling areas and cinemas", () => {
  const venues = new Map<string, RegionId | null>([
    ["vue-harrow", "north-west"],
    ["odeon-swiss-cottage", "north-west"],
    ["vue-islington", "central"],
    ["mystery-cinema", null],
  ]);

  test("with no areas selected, every known cinema is compatible", () => {
    const filters = {
      ...base,
      cinemas: ["mystery-cinema", "vue-harrow", "vue-islington"],
    };
    expect(reconcileSelections(filters, venues)).toEqual({
      filters,
      droppedCinemas: [],
    });
  });

  test("cinemas outside the selected areas are dropped and reported", () => {
    const result = reconcileSelections(
      {
        ...base,
        areas: ["north-west"],
        cinemas: ["odeon-swiss-cottage", "vue-harrow", "vue-islington"],
      },
      venues,
    );
    expect(result.filters.cinemas).toEqual([
      "odeon-swiss-cottage",
      "vue-harrow",
    ]);
    expect(result.droppedCinemas).toEqual(["vue-islington"]);
  });

  test("a cinema without a region never matches a selected area", () => {
    const result = reconcileSelections(
      { ...base, areas: ["central"], cinemas: ["mystery-cinema"] },
      venues,
    );
    expect(result.droppedCinemas).toEqual(["mystery-cinema"]);
  });

  test("unknown cinemas (e.g. old links) are dropped", () => {
    const result = reconcileSelections(
      { ...base, cinemas: ["closed-cinema", "vue-harrow"] },
      venues,
    );
    expect(result.filters.cinemas).toEqual(["vue-harrow"]);
    expect(result.droppedCinemas).toEqual(["closed-cinema"]);
  });

  test("other filters are untouched", () => {
    const filters: ListingFilters = {
      ...base,
      q: "dune",
      time: "late",
      format: "imax",
      page: 2,
      areas: ["central"],
      cinemas: ["vue-harrow"],
    };
    expect(reconcileSelections(filters, venues).filters).toEqual({
      ...filters,
      cinemas: [],
    });
  });
});

describe("changing selections", () => {
  test("toggling an area adds and removes it, in canonical order", () => {
    const one = toggleArea(base, "west");
    const two = toggleArea(one, "central");
    expect(two.areas).toEqual(["central", "west"]);
    expect(toggleArea(two, "west").areas).toEqual(["central"]);
  });

  test("selecting the last of the 7 areas means all areas", () => {
    let filters = base;
    for (const area of REGION_IDS) filters = toggleArea(filters, area);
    expect(filters.areas).toEqual([]);
  });

  test("toggling a cinema adds and removes it, sorted", () => {
    const added = toggleCinema(base, "vue-harrow").filters;
    const both = toggleCinema(added, "odeon-swiss-cottage").filters;
    expect(both.cinemas).toEqual(["odeon-swiss-cottage", "vue-harrow"]);
    expect(toggleCinema(both, "vue-harrow").filters.cinemas).toEqual([
      "odeon-swiss-cottage",
    ]);
  });

  test(`a ${MAX_SELECTED_CINEMAS + 1}st cinema is refused; removing one is always allowed`, () => {
    const full: ListingFilters = {
      ...base,
      cinemas: Array.from(
        { length: MAX_SELECTED_CINEMAS },
        (_, i) => `c-${String(i).padStart(2, "0")}`,
      ),
    };
    const refused = toggleCinema(full, "one-more");
    expect(refused).toEqual({ filters: full, limitReached: true });
    const removed = toggleCinema(full, "c-00");
    expect(removed.limitReached).toBe(false);
    expect(removed.filters.cinemas).toHaveLength(MAX_SELECTED_CINEMAS - 1);
  });

  test("an invalid cinema slug is ignored", () => {
    expect(toggleCinema(base, "../etc")).toEqual({
      filters: base,
      limitReached: false,
    });
  });

  test("every change resets the page", () => {
    const paged: ListingFilters = {
      ...base,
      page: 3,
      areas: ["north"],
      cinemas: ["vue-harrow"],
    };
    expect(toggleArea(paged, "west").page).toBeUndefined();
    expect(toggleCinema(paged, "vue-islington").filters.page).toBeUndefined();
    expect(clearAreas(paged).page).toBeUndefined();
    expect(clearCinemas(paged).page).toBeUndefined();
  });

  test("clear controls", () => {
    const filters: ListingFilters = {
      ...base,
      date: "2026-12-05",
      q: "dune",
      areas: ["north"],
      cinemas: ["vue-harrow"],
      time: "late",
      format: "imax",
      page: 2,
    };
    expect(clearAreas(filters)).toMatchObject({
      areas: [],
      cinemas: ["vue-harrow"],
      q: "dune",
    });
    expect(clearCinemas(filters)).toMatchObject({
      areas: ["north"],
      cinemas: [],
      q: "dune",
    });
    expect(clearAllFilters(filters)).toEqual({
      date: "2026-12-05",
      areas: [],
      cinemas: [],
    });
  });

  test("active filters and their count", () => {
    expect(hasActiveListingFilters(base)).toBe(false);
    expect(hasActiveListingFilters({ ...base, page: 2 })).toBe(false); // paging isn't filtering
    expect(hasActiveListingFilters({ ...base, q: "dune" })).toBe(true);
    expect(
      activeFilterCount({
        ...base,
        areas: ["north", "west"],
        cinemas: ["a", "b"],
        time: "late",
      }),
    ).toBe(3);
  });
});

describe("normalising directly", () => {
  test("areas and cinemas", () => {
    expect(normaliseAreas(["west", "mars", "central", "west"])).toEqual([
      "central",
      "west",
    ]);
    expect(normaliseCinemas(["b", "a", "b", "Not A Slug"])).toEqual(["a", "b"]);
  });
});

describe("filter UI helpers", () => {
  const option = (
    slug: string,
    region: RegionId | null,
    hasScreenings = true,
  ) => ({
    slug,
    name: slug.replace(/-/g, " "),
    region,
    neighbourhood: null,
    hasScreenings,
  });
  const cinemas = [
    option("central-one", "central"),
    option("central-quiet", "central", false),
    option("nw-one", "north-west"),
    option("nowhere", null),
  ];

  test("cinemaChoices: in the areas, with screenings, plus the selected ones", () => {
    expect(cinemaChoices(cinemas, [], []).map((c) => c.slug)).toEqual([
      "central-one",
      "nw-one",
      "nowhere",
    ]);
    expect(cinemaChoices(cinemas, ["central"], []).map((c) => c.slug)).toEqual([
      "central-one",
    ]);
    expect(
      cinemaChoices(cinemas, ["central"], ["central-quiet", "nw-one"]).map(
        (c) => c.slug,
      ),
    ).toEqual(["central-one", "central-quiet", "nw-one"]);
  });

  test("cinemasWithinAreas drops incompatible selections when areas change", () => {
    const regions = new Map<string, RegionId | null>([
      ["central-one", "central"],
      ["nw-one", "north-west"],
      ["nowhere", null],
    ]);
    expect(
      cinemasWithinAreas(["central-one", "nw-one", "nowhere"], [], regions),
    ).toEqual(["central-one", "nw-one", "nowhere"]);
    expect(
      cinemasWithinAreas(
        ["central-one", "nw-one", "nowhere"],
        ["north-west"],
        regions,
      ),
    ).toEqual(["nw-one"]);
    expect(cinemasWithinAreas(["gone"], ["central"], regions)).toEqual([]);
  });

  test.each([
    ["", true],
    ["vue", true],
    ["VUE north", true],
    ["finchley", true],
    ["vue south", false],
    ["ealing", false],
  ])("matchesCinemaSearch(Vue North Finchley, %j) → %s", (query, expected) => {
    expect(
      matchesCinemaSearch(
        { name: "Vue North Finchley", neighbourhood: "North Finchley" },
        query,
      ),
    ).toBe(expected);
  });

  test("search ignores accents and finds neighbourhoods", () => {
    expect(
      matchesCinemaSearch(
        { name: "Ciné Lumière", neighbourhood: null },
        "cine lumiere",
      ),
    ).toBe(true);
    expect(
      matchesCinemaSearch(
        { name: "The Ritzy Picturehouse", neighbourhood: "Brixton" },
        "brixton",
      ),
    ).toBe(true);
  });

  test("selectionSummary", () => {
    const words = { all: "All areas", plural: "areas" };
    expect(selectionSummary([], words)).toBe("All areas");
    expect(selectionSummary(["North"], words)).toBe("North");
    expect(selectionSummary(["North", "West"], words)).toBe("North, West");
    expect(selectionSummary(["North", "West", "East"], words)).toBe("3 areas");
  });
});
