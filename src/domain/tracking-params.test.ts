import { describe, expect, it } from "vitest";
import { listingFiltersHref, parseListingFilters } from "./listing-filters";
import { trackingParams, withTrackingParams } from "./tracking-params";

const today = "2026-12-02";

describe("trackingParams", () => {
  it("keeps the standard UTM parameters in a fixed order", () => {
    expect(
      trackingParams({
        utm_content: "hero",
        utm_source: "newsletter",
        utm_medium: "email",
        utm_campaign: "winter",
        utm_term: "imax",
        utm_id: "42",
      }),
    ).toEqual([
      ["utm_source", "newsletter"],
      ["utm_medium", "email"],
      ["utm_campaign", "winter"],
      ["utm_term", "imax"],
      ["utm_content", "hero"],
      ["utm_id", "42"],
    ]);
  });

  it("ignores other parameters, including filters and look-alikes", () => {
    expect(
      trackingParams({
        area: "north",
        fbclid: "x",
        gclid: "y",
        utm_foo: "z",
        UTM_SOURCE: "w",
      }),
    ).toEqual([]);
  });

  it("keeps only the first of repeated values; drops empty and overlong ones", () => {
    expect(
      trackingParams({
        utm_source: ["a", "b"],
        utm_medium: "",
        utm_campaign: "x".repeat(201),
        utm_term: "x".repeat(200),
      }),
    ).toEqual([
      ["utm_source", "a"],
      ["utm_term", "x".repeat(200)],
    ]);
  });
});

describe("withTrackingParams", () => {
  it("appends after the filter parameters, encoded", () => {
    expect(
      withTrackingParams("/?area=north", [
        ["utm_source", "news letter"],
        ["utm_medium", "a&b"],
      ]),
    ).toBe("/?area=north&utm_source=news+letter&utm_medium=a%26b");
  });

  it("works on a URL without parameters, and leaves it alone with none", () => {
    expect(withTrackingParams("/", [["utm_source", "x"]])).toBe(
      "/?utm_source=x",
    );
    expect(withTrackingParams("/?area=north", [])).toBe("/?area=north");
  });
});

describe("tracking parameters never affect filters or canonical URLs", () => {
  const raw = {
    area: "north",
    utm_source: "newsletter",
    utm_campaign: "winter",
  };

  it("are ignored by the filter parser", () => {
    expect(parseListingFilters(raw, today)).toEqual(
      parseListingFilters({ area: "north" }, today),
    );
  });

  it("are not in the canonical (SEO) URL", () => {
    expect(listingFiltersHref(parseListingFilters(raw, today), today)).toBe(
      "/?area=north",
    );
  });

  it("redirect target is stable: re-parsing it gives the same URL", () => {
    const target = withTrackingParams(
      listingFiltersHref(parseListingFilters(raw, today), today),
      trackingParams(raw),
    );
    expect(target).toBe(
      "/?area=north&utm_source=newsletter&utm_campaign=winter",
    );
    const again = Object.fromEntries(new URLSearchParams(target.slice(2)));
    expect(
      withTrackingParams(
        listingFiltersHref(parseListingFilters(again, today), today),
        trackingParams(again),
      ),
    ).toBe(target);
  });
});
