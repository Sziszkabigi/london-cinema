import { describe, expect, test } from "vitest";
import {
  freshnessCutoff,
  isListingFresh,
  isScreeningSourceFresh,
} from "./freshness";

const now = new Date("2026-12-01T12:00:00Z");

describe("listings freshness", () => {
  test("the cutoff is exactly three days before now", () => {
    expect(freshnessCutoff(now)).toEqual(new Date("2026-11-28T12:00:00Z"));
  });

  test("fresh up to and including the cutoff", () => {
    expect(isListingFresh(new Date("2026-12-01T06:00:00Z"), now)).toBe(true);
    expect(isListingFresh(new Date("2026-11-28T12:00:00Z"), now)).toBe(true);
  });

  test("stale after three days", () => {
    expect(isListingFresh(new Date("2026-11-28T11:59:59Z"), now)).toBe(false);
  });

  test("never completely synced means not fresh", () => {
    expect(isListingFresh(null, now)).toBe(false);
  });
});

describe("seed listings are exempt; real data isn't", () => {
  const longAgo = new Date("2026-10-01T00:00:00Z");

  test("seed screenings stay visible long after seeding", () => {
    expect(isScreeningSourceFresh("seed", null, now)).toBe(true);
    expect(isScreeningSourceFresh("seed", longAgo, now)).toBe(true);
  });

  test("real sources follow the three-day rule", () => {
    expect(isScreeningSourceFresh("clusterflick", longAgo, now)).toBe(false);
    expect(isScreeningSourceFresh("clusterflick", null, now)).toBe(false);
    expect(
      isScreeningSourceFresh(
        "clusterflick",
        new Date("2026-11-30T00:00:00Z"),
        now,
      ),
    ).toBe(true);
  });

  test("only the exact source name 'seed' is exempt", () => {
    for (const source of ["Seed", "seed ", "seed-x", "seeds", ""]) {
      expect(isScreeningSourceFresh(source, longAgo, now), source).toBe(false);
    }
  });
});
