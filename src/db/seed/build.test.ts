import { describe, expect, test } from "vitest";
import { addDays, londonDateOf } from "@/domain/london-time";
import { buildSeedScreenings } from "./build";
import {
  SEED_FILMS,
  SEED_FIRST_DAY_OFFSET,
  SEED_LAST_DAY_OFFSET,
  SEED_PROGRAMME,
  SEED_VENUES,
} from "./data";

// A fixed "today" keeps the tests deterministic. 2026-11-30 is a Monday.
const TODAY = "2026-11-30";
const screenings = buildSeedScreenings(TODAY, SEED_PROGRAMME);

describe("seed data integrity", () => {
  test("every programme entry refers to a known venue and film", () => {
    const venueSlugs = new Set(SEED_VENUES.map((v) => v.slug));
    const filmSlugs = new Set(SEED_FILMS.map((f) => f.slug));
    for (const entry of SEED_PROGRAMME) {
      expect(venueSlugs, entry.venue).toContain(entry.venue);
      expect(filmSlugs, entry.film).toContain(entry.film);
    }
  });

  test("venues cover several neighbourhoods, with more than one venue in some", () => {
    const perArea = new Map<string, number>();
    for (const v of SEED_VENUES)
      perArea.set(v.neighbourhood, (perArea.get(v.neighbourhood) ?? 0) + 1);
    expect(perArea.size).toBeGreaterThanOrEqual(3);
    expect(Math.max(...perArea.values())).toBeGreaterThan(1);
  });

  test("venue and film slugs and TMDB ids are unique", () => {
    const unique = <T>(values: T[]) => new Set(values).size === values.length;
    expect(unique(SEED_VENUES.map((v) => v.slug))).toBe(true);
    expect(unique(SEED_FILMS.map((f) => f.slug))).toBe(true);
    const tmdbIds = SEED_FILMS.flatMap((f) => (f.tmdbId ? [f.tmdbId] : []));
    expect(unique(tmdbIds)).toBe(true);
  });
});

describe("buildSeedScreenings", () => {
  test("produces no duplicate source refs (so inserts can't collide)", () => {
    const refs = screenings.map((s) => s.sourceRef);
    expect(new Set(refs).size).toBe(refs.length);
  });

  test("is deterministic", () => {
    expect(buildSeedScreenings(TODAY, SEED_PROGRAMME)).toEqual(screenings);
  });

  test("covers the seed window, including yesterday", () => {
    const dates = new Set(screenings.map((s) => londonDateOf(s.startsAt)));
    expect(dates).toContain(addDays(TODAY, SEED_FIRST_DAY_OFFSET));
    expect(dates).toContain(TODAY);
    expect(dates).toContain(addDays(TODAY, SEED_LAST_DAY_OFFSET));
    expect(dates.size).toBe(SEED_LAST_DAY_OFFSET - SEED_FIRST_DAY_OFFSET + 1);
  });

  test("stores London wall-clock times correctly (winter: GMT)", () => {
    const imax = screenings.find(
      (s) =>
        s.sourceRef ===
        "cineworld-leicester-square/dune-part-two-2024/2026-11-30T20:45/imax",
    );
    expect(imax?.startsAt.toISOString()).toBe("2026-11-30T20:45:00.000Z");
    expect(imax?.soldOut).toBe(true);
  });

  test("respects weekday-only entries", () => {
    const relaxed = screenings.filter((s) => s.relaxed);
    expect(relaxed.length).toBeGreaterThan(0);
    // The relaxed screening runs on Saturdays only (5 December 2026).
    for (const s of relaxed)
      expect(londonDateOf(s.startsAt)).toBe("2026-12-05");
  });

  test("covers every chain, an independent, each flag and several formats", () => {
    const venueChains = new Map(SEED_VENUES.map((v) => [v.slug, v.chain]));
    const chains = new Set(screenings.map((s) => venueChains.get(s.venueSlug)));
    for (const chain of [
      "cineworld",
      "odeon",
      "vue",
      "picturehouse",
      "everyman",
      null,
    ]) {
      expect(chains).toContain(chain);
    }

    for (const flag of [
      "subtitled",
      "audioDescribed",
      "hardOfHearing",
      "relaxed",
      "babyFriendly",
      "soldOut",
    ] as const) {
      expect(
        screenings.some((s) => s[flag]),
        flag,
      ).toBe(true);
    }

    const formats = new Set(screenings.flatMap((s) => s.formats));
    for (const format of ["imax", "4dx", "dolby-cinema", "35mm"]) {
      expect(formats).toContain(format);
    }
    // Most screenings are standard (no special format).
    expect(screenings.some((s) => s.formats.length === 0)).toBe(true);
  });

  test("booking links never point at real ticketing sites", () => {
    for (const s of screenings) {
      expect(new URL(s.bookingUrl).hostname).toBe("example.com");
    }
  });
});
