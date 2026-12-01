import { describe, expect, test } from "vitest";
import { isRegionId } from "@/domain/regions";
import { isSlug } from "@/domain/slug";
import { VENUES } from "./venues";

const unique = <T>(values: T[]) => new Set(values).size === values.length;

describe("venue config", () => {
  test("the five chains plus BFI Southbank, BFI IMAX and the Prince Charles Cinema", () => {
    const perChain = VENUES.reduce<Record<string, number>>((acc, v) => {
      const key = v.chain ?? "independent";
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {});
    expect(perChain).toEqual({
      cineworld: 12,
      odeon: 19,
      vue: 15,
      picturehouse: 11,
      everyman: 17,
      independent: 3,
    });
    expect(VENUES.map((v) => v.slug)).toEqual(
      expect.arrayContaining([
        "bfi-southbank",
        "bfi-imax",
        "prince-charles-cinema",
      ]),
    );
  });

  test("77 venues in total", () => {
    expect(VENUES).toHaveLength(77);
  });

  test("slugs are valid URL slugs and unique", () => {
    for (const v of VENUES) expect(isSlug(v.slug), v.slug).toBe(true);
    expect(unique(VENUES.map((v) => v.slug))).toBe(true);
  });

  test("chain venues' slugs start with the chain", () => {
    for (const v of VENUES) {
      if (v.chain) expect(v.slug.startsWith(`${v.chain}-`), v.slug).toBe(true);
    }
  });

  test("each Clusterflick id maps to exactly one venue", () => {
    const ids = VENUES.map((v) => v.sources.clusterflick);
    expect(ids.every(Boolean)).toBe(true);
    expect(unique(ids)).toBe(true);
  });

  test("every venue's listings source is one it's mapped to", () => {
    for (const v of VENUES) {
      expect(v.sources[v.listingsSource], v.slug).toBeTruthy();
    }
  });

  test("venues per region (reviewed 2026-12-01)", () => {
    const perRegion = VENUES.reduce<Record<string, number>>((acc, v) => {
      acc[v.region] = (acc[v.region] ?? 0) + 1;
      return acc;
    }, {});
    expect(perRegion).toEqual({
      central: 19,
      north: 10,
      "north-west": 7,
      east: 9,
      "south-east": 11,
      "south-west": 10,
      west: 11,
    });
  });

  test("regions are known; neighbourhoods are non-empty when set", () => {
    for (const v of VENUES) {
      expect(isRegionId(v.region), v.slug).toBe(true);
      if (v.neighbourhood !== null) {
        expect(v.neighbourhood.trim().length, v.slug).toBeGreaterThan(0);
      }
    }
  });
});
