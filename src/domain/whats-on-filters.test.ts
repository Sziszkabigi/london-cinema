import { describe, expect, test } from "vitest";
import {
  hasActiveFilters,
  parseWhatsOnFilters,
  whatsOnHref,
} from "./whats-on-filters";

const TODAY = "2026-11-30";

describe("parseWhatsOnFilters", () => {
  test("no parameters: today, no filters", () => {
    expect(parseWhatsOnFilters({}, TODAY)).toEqual({ date: TODAY });
  });

  test("accepts a full, valid set", () => {
    expect(
      parseWhatsOnFilters(
        {
          date: "2026-12-01",
          q: "dune",
          cinema: "vue-islington",
          area: "islington",
          format: "imax",
          time: "evening",
        },
        TODAY,
      ),
    ).toEqual({
      date: "2026-12-01",
      q: "dune",
      cinema: "vue-islington",
      area: "islington",
      format: "imax",
      time: "evening",
    });
  });

  test.each([
    ["not a date", "tomorrow"],
    ["impossible date", "2026-02-30"],
    ["in the past", "2026-11-29"],
    ["too far ahead (beyond 14 days)", "2026-12-14"],
  ])("date falls back to today: %s", (_, date) => {
    expect(parseWhatsOnFilters({ date }, TODAY).date).toBe(TODAY);
  });

  test("the last selectable day (today + 13) is allowed", () => {
    expect(parseWhatsOnFilters({ date: "2026-12-13" }, TODAY).date).toBe(
      "2026-12-13",
    );
  });

  test("drops invalid values but keeps the valid ones", () => {
    expect(
      parseWhatsOnFilters(
        {
          cinema: "Vue Islington!", // not a slug
          area: "mars", // unknown area
          format: "imax",
          time: "midnight", // unknown time of day
        },
        TODAY,
      ),
    ).toEqual({ date: TODAY, format: "imax" });
  });

  test("search text is trimmed, whitespace collapsed, length capped", () => {
    expect(parseWhatsOnFilters({ q: "  the   godfather " }, TODAY).q).toBe(
      "the godfather",
    );
    expect(parseWhatsOnFilters({ q: "   " }, TODAY).q).toBeUndefined();
    expect(parseWhatsOnFilters({ q: "x".repeat(500) }, TODAY).q).toHaveLength(
      100,
    );
  });

  test("repeated parameters use the first value", () => {
    expect(
      parseWhatsOnFilters({ format: ["35mm", "imax"] }, TODAY).format,
    ).toBe("35mm");
  });
});

describe("hasActiveFilters", () => {
  test("the date alone is not a filter", () => {
    expect(hasActiveFilters({ date: "2026-12-01" })).toBe(false);
  });
  test("any other value is", () => {
    expect(hasActiveFilters({ date: TODAY, q: "dune" })).toBe(true);
    expect(hasActiveFilters({ date: TODAY, time: "late" })).toBe(true);
  });
});

describe("rejects over-long slugs", () => {
  test("a 101-character slug is dropped", () => {
    expect(
      parseWhatsOnFilters({ cinema: "a".repeat(101) }, TODAY).cinema,
    ).toBeUndefined();
  });
});

describe("whatsOnHref", () => {
  test("today with no filters is the clean home URL", () => {
    expect(whatsOnHref({ date: TODAY }, TODAY)).toBe("/");
  });

  test("parameters in a fixed order, encoded", () => {
    expect(
      whatsOnHref(
        {
          date: "2026-12-01",
          q: "the godfather",
          area: "kings-cross",
          time: "late",
        },
        TODAY,
      ),
    ).toBe("/?date=2026-12-01&q=the+godfather&area=kings-cross&time=late");
  });

  test("round trip: parse(href(filters)) gives the same filters", () => {
    const filters = {
      date: "2026-12-03",
      q: "Spirited Away",
      cinema: "picturehouse-central",
      area: "west-end" as const,
      format: "35mm",
      time: "afternoon" as const,
    };
    const href = whatsOnHref(filters, TODAY);
    const params = Object.fromEntries(new URL(href, "http://x").searchParams);
    expect(parseWhatsOnFilters(params, TODAY)).toEqual(filters);
  });
});
