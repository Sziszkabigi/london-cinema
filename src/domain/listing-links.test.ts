import { describe, expect, it } from "vitest";
import {
  canonicalRedirect,
  cinemaPageFilters,
  cinemaPageHref,
  clearFiltersHref,
  dateHref,
  emptyStateActions,
  filmHref,
  filmPageFilters,
  filmsListHref,
  filterChips,
  hiddenCinemasHref,
  pageHref,
  parseFilmsList,
  requestedHref,
  whatsOnHref,
  withSearch,
} from "./listing-links";
import {
  type ListingFilters,
  listingFiltersHref,
  parseListingFilters,
} from "./listing-filters";
import type { RegionId } from "./regions";

const today = "2026-12-02";
const tomorrow = "2026-12-03";

/** Everything selected, on page 3. */
const full: ListingFilters = {
  date: tomorrow,
  q: "dune",
  areas: ["central", "north"],
  cinemas: ["picturehouse-central", "vue-islington"],
  format: "imax",
  time: "evening",
  page: 3,
};
const fullQuery =
  "q=dune&area=central&area=north&cinema=picturehouse-central&cinema=vue-islington&format=imax&time=evening";

const regionOf = new Map<string, RegionId | null>([
  ["picturehouse-central", "central"],
  ["vue-islington", "north"],
]);
const cinemaName = new Map([
  ["picturehouse-central", "Picturehouse Central"],
  ["vue-islington", "Vue Islington"],
]);

/** Parses a built href back into filters (the server's view of the link). */
function parse(href: string, at = today): ListingFilters {
  const url = new URL(href, "http://x");
  const raw: Record<string, string[]> = {};
  for (const [k, v] of url.searchParams) (raw[k] ??= []).push(v);
  return parseListingFilters(raw, at);
}

describe("What's on links", () => {
  it("whatsOnHref keeps every selection but the page", () => {
    expect(whatsOnHref(full, today)).toBe(`/?date=${tomorrow}&${fullQuery}`);
  });

  it("dateHref changes only the date (and resets the page)", () => {
    expect(dateHref(full, "2026-12-05", today)).toBe(
      `/?date=2026-12-05&${fullQuery}`,
    );
    // Today is written as no date at all.
    expect(dateHref(full, today, today)).toBe(`/?${fullQuery}`);
  });

  it("dateHref keeps a selected cinema even if it has nothing that day", () => {
    const f: ListingFilters = { date: today, areas: [], cinemas: ["x-y"] };
    expect(dateHref(f, tomorrow, today)).toBe(`/?date=${tomorrow}&cinema=x-y`);
  });

  it("withSearch sets or clears the search, keeping the rest, page 1", () => {
    expect(listingFiltersHref(withSearch(full, "alien"), today)).toBe(
      `/?date=${tomorrow}&q=alien&${fullQuery.slice("q=dune&".length)}`,
    );
    const cleared = withSearch(full, undefined);
    expect(cleared.q).toBeUndefined();
    expect(cleared.page).toBeUndefined();
    expect(cleared.cinemas).toEqual(full.cinemas);
  });

  it("pageHref keeps every selection; page 1 has no parameter", () => {
    expect(pageHref(full, 4, today)).toBe(
      `/?date=${tomorrow}&${fullQuery}&page=4`,
    );
    expect(pageHref(full, 1, today)).toBe(`/?date=${tomorrow}&${fullQuery}`);
  });

  it("every What's on link parses back to the same selections", () => {
    for (const href of [
      whatsOnHref(full, today),
      dateHref(full, "2026-12-05", today),
      pageHref(full, 2, today),
    ]) {
      const back = parse(href);
      expect(back.areas).toEqual(full.areas);
      expect(back.cinemas).toEqual(full.cinemas);
      expect(back.time).toBe(full.time);
      expect(back.format).toBe(full.format);
      expect(back.q).toBe(full.q);
    }
  });
});

describe("film and cinema page links", () => {
  it("film pages get date, areas, cinemas, time and format (no search, no page)", () => {
    expect(filmPageFilters(full)).toEqual({
      date: tomorrow,
      areas: full.areas,
      cinemas: full.cinemas,
      time: "evening",
      format: "imax",
    });
    expect(filmHref("dune-part-two-2024", full, today)).toBe(
      `/films/dune-part-two-2024?date=${tomorrow}&area=central&area=north&cinema=picturehouse-central&cinema=vue-islington&format=imax&time=evening`,
    );
  });

  it("film links open the same date (one date per film page), never a page number", () => {
    const plain: ListingFilters = { date: today, areas: [], cinemas: [] };
    expect(filmHref("dune", plain, today)).toBe("/films/dune");
    expect(filmHref("dune", { ...plain, date: tomorrow, page: 3 }, today)).toBe(
      `/films/dune?date=${tomorrow}`,
    );
  });

  it("film page links: dates reset the page; pages keep every selection", () => {
    const onFilm = { ...filmPageFilters(full), page: 2 };
    // A date link drops the page (filmPageFilters never carries one).
    expect(filmHref("dune", { ...onFilm, date: "2026-12-05" }, today)).toBe(
      "/films/dune?date=2026-12-05&area=central&area=north&cinema=picturehouse-central&cinema=vue-islington&format=imax&time=evening",
    );
    // Page links on a film's page keep the date and filters.
    expect(pageHref(filmPageFilters(full), 3, today, "/films/dune")).toBe(
      `/films/dune?date=${tomorrow}&area=central&area=north&cinema=picturehouse-central&cinema=vue-islington&format=imax&time=evening&page=3`,
    );
    expect(pageHref(filmPageFilters(full), 1, today, "/films/dune")).toBe(
      `/films/dune?date=${tomorrow}&area=central&area=north&cinema=picturehouse-central&cinema=vue-islington&format=imax&time=evening`,
    );
  });

  it("cinema pages get date, time and format only", () => {
    expect(cinemaPageFilters(full)).toEqual({
      date: tomorrow,
      areas: [],
      cinemas: [],
      time: "evening",
      format: "imax",
    });
    expect(cinemaPageHref("vue-islington", full, today)).toBe(
      `/cinemas/vue-islington?date=${tomorrow}&format=imax&time=evening`,
    );
    expect(
      cinemaPageHref(
        "vue-islington",
        { date: today, areas: [], cinemas: [] },
        today,
      ),
    ).toBe("/cinemas/vue-islington");
  });
});

describe("filterChips", () => {
  const options = { path: "/", today, cinemaName, regionOf };

  it("one chip per selection of the given kinds, each removing only it", () => {
    const chips = filterChips(full, {
      ...options,
      kinds: ["areas", "cinemas", "time", "format"],
    });
    expect(chips.map((c) => c.label)).toEqual([
      "Central",
      "North",
      "Picturehouse Central",
      "Vue Islington",
      "Evening (17:00–21:00)",
      "IMAX",
    ]);
    const time = chips.find((c) => c.key === "time:evening");
    expect(parse(time?.href ?? "")).toEqual({
      ...full,
      page: undefined,
      time: undefined,
    });
  });

  it("removing an area also removes the cinemas only it allowed", () => {
    const [central] = filterChips(full, { ...options, kinds: ["areas"] });
    const after = parse(central.href);
    expect(after.areas).toEqual(["north"]);
    expect(after.cinemas).toEqual(["vue-islington"]);
  });

  it("removing the last area keeps every cinema (all areas allow them)", () => {
    const f: ListingFilters = {
      date: today,
      areas: ["north"],
      cinemas: ["vue-islington"],
    };
    const [north] = filterChips(f, { ...options, kinds: ["areas"] });
    expect(north.href).toBe("/?cinema=vue-islington");
  });

  it("builds links for any page and only the requested kinds", () => {
    const chips = filterChips(full, {
      ...options,
      path: "/cinemas/vue-islington",
      kinds: ["time", "format"],
    });
    expect(chips.map((c) => c.href)).toEqual([
      `/cinemas/vue-islington?date=${tomorrow}&${fullQuery}`.replace(
        "&time=evening",
        "",
      ),
      `/cinemas/vue-islington?date=${tomorrow}&${fullQuery}`.replace(
        "&format=imax",
        "",
      ),
    ]);
  });

  it("clearFiltersHref keeps only the date", () => {
    expect(clearFiltersHref(full, today)).toBe(`/?date=${tomorrow}`);
    expect(clearFiltersHref(full, today, "/films/dune")).toBe(
      `/films/dune?date=${tomorrow}`,
    );
  });
});

describe("emptyStateActions", () => {
  // The browsing window: today (2 Dec) to 8 Dec.
  const range = { today, lastDate: "2026-12-08" };

  it("offers the next date with screenings and each removable filter, keeping the rest", () => {
    const actions = emptyStateActions(full, range, "2026-12-06");
    expect(actions.map((a) => a.kind)).toEqual([
      "next-screenings",
      "any-time",
      "all-formats",
      "clear-search",
      "clear",
    ]);
    const byKind = Object.fromEntries(actions.map((a) => [a.kind, a.href]));
    // A link, never an automatic jump; every selection kept.
    expect(parse(byKind["next-screenings"])).toEqual({
      ...full,
      date: "2026-12-06",
      page: undefined,
    });
    expect(parse(byKind["any-time"]).time).toBeUndefined();
    expect(parse(byKind["any-time"]).cinemas).toEqual(full.cinemas);
    expect(parse(byKind["all-formats"]).format).toBeUndefined();
    expect(parse(byKind["clear-search"]).q).toBeUndefined();
    expect(parse(byKind["clear-search"]).areas).toEqual(full.areas);
    expect(byKind.clear).toBe(`/?date=${tomorrow}`);
  });

  it("no next-screenings link without a later date in the window", () => {
    const f: ListingFilters = { date: tomorrow, areas: ["north"], cinemas: [] };
    for (const next of [null, "2026-12-09", "2027-12-08", tomorrow, today]) {
      expect(emptyStateActions(f, range, next).map((a) => a.kind)).toEqual([
        "clear",
      ]);
    }
  });

  it("the window's last day is still offered", () => {
    const f: ListingFilters = { date: tomorrow, areas: ["north"], cinemas: [] };
    expect(emptyStateActions(f, range, "2026-12-08")[0].href).toBe(
      "/?date=2026-12-08&area=north",
    );
  });
});

describe("canonicalRedirect", () => {
  it("is null for a canonical URL, with or without UTM parameters", () => {
    expect(canonicalRedirect("/", { area: "north" }, "/?area=north")).toBe(
      null,
    );
    expect(
      canonicalRedirect(
        "/films/dune",
        { date: tomorrow, utm_source: "x" },
        `/films/dune?date=${tomorrow}`,
      ),
    ).toBe(null);
  });

  it("redirects anything else to the canonical URL, keeping UTMs", () => {
    expect(
      canonicalRedirect(
        "/films/dune",
        { utm_source: "x", q: "dune", date: tomorrow },
        `/films/dune?date=${tomorrow}`,
      ),
    ).toBe(`/films/dune?date=${tomorrow}&utm_source=x`);
  });

  it("requestedHref rebuilds repeated parameters in order", () => {
    expect(requestedHref("/", { area: ["north", "central"], q: "a b" })).toBe(
      "/?area=north&area=central&q=a+b",
    );
    expect(requestedHref("/cinemas/x", {})).toBe("/cinemas/x");
  });
});

describe("hiddenCinemasHref (Show all cinemas)", () => {
  it("the film plus the page's date and filters, without the page", () => {
    expect(hiddenCinemasHref("dune-part-two-2024", full, today)).toBe(
      `/api/whats-on/cinemas?film=dune-part-two-2024&date=${tomorrow}&${fullQuery}`,
    );
    const plain: ListingFilters = { date: today, areas: [], cinemas: [] };
    expect(hiddenCinemasHref("dune", plain, today)).toBe(
      "/api/whats-on/cinemas?film=dune",
    );
  });

  it("parses back to the same filters", () => {
    const href = hiddenCinemasHref("dune", full, today);
    expect(parse(href)).toEqual({ ...full, page: undefined });
  });
});

describe("Films list URLs (Stage 9)", () => {
  /** Where /films with these parameters ends up (null: already there). */
  const redirectFor = (raw: Record<string, string | string[]>) =>
    canonicalRedirect("/films", raw, filmsListHref(parseFilmsList(raw)));

  it("builds canonical URLs: q, then page; never page 1", () => {
    expect(filmsListHref({})).toBe("/films");
    expect(filmsListHref({ q: "dune" })).toBe("/films?q=dune");
    expect(filmsListHref({ page: 2 })).toBe("/films?page=2");
    expect(filmsListHref({ q: "the end", page: 3 })).toBe(
      "/films?q=the+end&page=3",
    );
    expect(filmsListHref({ q: "dune", page: 1 })).toBe("/films?q=dune");
    // Search text is encoded.
    expect(filmsListHref({ q: "100% & co" })).toBe("/films?q=100%25+%26+co");
  });

  it("parses untrusted parameters, dropping invalid values", () => {
    expect(parseFilmsList({})).toEqual({});
    expect(parseFilmsList({ q: "  dune   part  ", page: "2" })).toEqual({
      q: "dune part",
      page: 2,
    });
    for (const page of ["1", "0", "-3", "2.5", "abc", "", "99999999"]) {
      expect(parseFilmsList({ page })).toEqual({});
    }
    expect(parseFilmsList({ q: "   " })).toEqual({});
    // Repeated parameters: the first value.
    expect(parseFilmsList({ q: ["alien", "dune"], page: ["3", "2"] })).toEqual({
      q: "alien",
      page: 3,
    });
    // Search text is capped at 100 characters.
    expect(parseFilmsList({ q: "x".repeat(150) }).q).toHaveLength(100);
    // Other parameters aren't Films list selections.
    expect(parseFilmsList({ date: tomorrow, area: "central" })).toEqual({});
  });

  it("canonical URLs stay; everything else redirects (keeping UTMs)", () => {
    expect(redirectFor({})).toBe(null);
    expect(redirectFor({ q: "dune" })).toBe(null);
    expect(redirectFor({ page: "2" })).toBe(null);
    expect(redirectFor({ q: "the end", page: "2" })).toBe(null);
    expect(redirectFor({ q: "dune", utm_source: "x" })).toBe(null);

    expect(redirectFor({ page: "1" })).toBe("/films");
    expect(redirectFor({ page: "abc" })).toBe("/films");
    expect(redirectFor({ q: "" })).toBe("/films");
    expect(redirectFor({ q: "  " })).toBe("/films");
    expect(redirectFor({ q: "  dune " })).toBe("/films?q=dune");
    expect(redirectFor({ page: "2", q: "dune" })).toBe("/films?q=dune&page=2");
    expect(redirectFor({ q: ["dune", "alien"] })).toBe("/films?q=dune");
    expect(redirectFor({ date: tomorrow })).toBe("/films");
    expect(redirectFor({ utm_source: "x", page: "1" })).toBe(
      "/films?utm_source=x",
    );
    expect(redirectFor({ utm_medium: "m", q: "dune", utm_source: "s" })).toBe(
      "/films?q=dune&utm_source=s&utm_medium=m",
    );
  });
});
