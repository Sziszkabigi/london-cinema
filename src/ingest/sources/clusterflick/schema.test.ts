import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  indexSchema,
  latestSchema,
  parseIndexVenue,
  parseVenueFile,
} from "./schema";

const fixture = (path: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, "fixtures", path), "utf8"));

/** A valid movie showing with one performance; override parts per test. */
const performance = (overrides: Record<string, unknown> = {}) => ({
  time: 1_796_140_800_000,
  screen: "1",
  notes: "",
  bookingUrl: "https://example.com/book",
  status: {},
  accessibility: {},
  format: {},
  occasions: {},
  ...overrides,
});
const showing = (overrides: Record<string, unknown> = {}) => ({
  showingId: "venue-1",
  title: "Alien",
  url: "https://example.com/alien",
  category: "movie",
  overview: { categories: [], directors: [], actors: [], duration: 7_020_000 },
  performances: [performance()],
  ...overrides,
});

describe("real fixtures parse without rejections", () => {
  test.each([
    // [venue file, imported showings, excluded showings]
    ["odeon.co.uk-greenwich", 8, 0],
    ["bfi.org.uk-southbank", 3, 5],
    ["princecharlescinema.com", 6, 2],
    ["picturehouses.com-the-ritzy", 3, 5],
  ])("%s", (venue, imported, excluded) => {
    const result = parseVenueFile(fixture(`venues/${venue}.json`));
    if (!result.ok) throw new Error(result.error);
    expect(result.file.rejections).toEqual([]);
    expect(result.file.showings).toHaveLength(imported);
    expect(result.file.excludedShowings).toBe(excluded);
  });

  test("screens are optional (the Prince Charles Cinema never sends one)", () => {
    const result = parseVenueFile(
      fixture("venues/princecharlescinema.com.json"),
    );
    if (!result.ok) throw new Error(result.error);
    const screens = result.file.showings.flatMap((s) =>
      s.performances.map((p) => p.screen),
    );
    expect(screens.every((s) => s === undefined)).toBe(true);
  });

  test("double bills keep one TMDB id per film", () => {
    const result = parseVenueFile(fixture("venues/bfi.org.uk-southbank.json"));
    if (!result.ok) throw new Error(result.error);
    const double = result.file.showings.find(
      (s) => s.category === "multiple-movies",
    );
    expect(double?.themoviedbs?.length).toBeGreaterThanOrEqual(2);
  });

  test("latest.json and index.json fixtures are valid", () => {
    expect(
      latestSchema.parse(fixture("latest.json")).releases.data.tag,
    ).toMatch(/^\d{8}\.\d{6}$/);
    const index = indexSchema.parse(fixture("index.json"));
    expect(parseIndexVenue(index, "odeon.co.uk-greenwich").kind).toBe("venue");
  });
});

describe("licence boundary", () => {
  test("only the TMDB id survives parsing; TMDB text is stripped", () => {
    const result = parseVenueFile([
      showing({
        themoviedb: {
          id: 348,
          title: "Alien",
          releaseDate: "1979-05-25",
          summary: "In space, no one can hear you scream.",
        },
        overview: {
          categories: ["Horror"],
          directors: ["Ridley Scott"],
          actors: ["Sigourney Weaver"],
          trailer: "https://example.com/trailer",
          year: "1979",
          duration: 7_020_000,
          classification: "15",
        },
      }),
    ]);
    if (!result.ok) throw new Error(result.error);
    const [parsed] = result.file.showings;
    expect(parsed.themoviedb).toEqual({ id: 348 });
    expect(parsed.overview).toEqual({
      duration: 7_020_000,
      classification: "15",
    });
  });
});

describe("record-by-record validation", () => {
  test("a file that isn't an array fails as a whole", () => {
    expect(parseVenueFile({ showings: [] })).toEqual({
      ok: false,
      error: "Venue file is not a JSON array",
    });
  });

  test("an empty array is valid (and empty)", () => {
    expect(parseVenueFile([])).toEqual({
      ok: true,
      file: { showings: [], excludedShowings: 0, rejections: [] },
    });
  });

  test("one bad performance is rejected; the rest of the showing is kept", () => {
    const result = parseVenueFile([
      showing({
        performances: [performance(), performance({ time: "tonight" })],
      }),
    ]);
    if (!result.ok) throw new Error(result.error);
    expect(result.file.showings[0].performances).toHaveLength(1);
    expect(result.file.rejections).toEqual([
      {
        showingId: "venue-1",
        performance: 1,
        reason: expect.stringContaining("time"),
      },
    ]);
  });

  test("a showing whose performances are all invalid isn't kept", () => {
    const result = parseVenueFile([
      showing({ performances: [performance({ notes: undefined })] }),
    ]);
    if (!result.ok) throw new Error(result.error);
    expect(result.file.showings).toEqual([]);
    expect(result.file.rejections).toHaveLength(1);
  });

  test("a showing missing its title is rejected, with its id", () => {
    const result = parseVenueFile([
      showing({ title: "" }),
      showing({ showingId: "venue-2" }),
    ]);
    if (!result.ok) throw new Error(result.error);
    expect(result.file.showings.map((s) => s.showingId)).toEqual(["venue-2"]);
    expect(result.file.rejections[0]).toMatchObject({
      showingId: "venue-1",
      performance: null,
    });
  });

  test("a showing with no category is rejected (not silently excluded)", () => {
    const result = parseVenueFile([showing({ category: undefined })]);
    if (!result.ok) throw new Error(result.error);
    expect(result.file.rejections).toHaveLength(1);
  });

  test("excluded categories are skipped without validation", () => {
    const result = parseVenueFile([
      { category: "quiz", title: 42 }, // malformed, but not ours to store
      { category: "some-future-category" },
    ]);
    if (!result.ok) throw new Error(result.error);
    expect(result.file).toEqual({
      showings: [],
      excludedShowings: 2,
      rejections: [],
    });
  });

  test("unknown extra fields and new format values are tolerated", () => {
    const result = parseVenueFile([
      showing({
        newField: true,
        performances: [
          performance({ format: { source: "8mm" }, somethingNew: 1 }),
        ],
      }),
    ]);
    if (!result.ok) throw new Error(result.error);
    expect(result.file.rejections).toEqual([]);
    expect(result.file.showings[0].performances[0].format.source).toBe("8mm");
  });

  test("rejection reasons never include the rejected value", () => {
    const secret = "javascript:alert(document.cookie)";
    const result = parseVenueFile([showing({ title: { secret } })]);
    if (!result.ok) throw new Error(result.error);
    expect(result.file.rejections[0].reason).not.toContain(secret);
  });
});

describe("index", () => {
  const validIndex = () => ({
    licence: "CC BY 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    terms: "https://clusterflick.com/data-licence/",
    generatedAt: "2026-12-01T08:56:32.597Z",
    releases: { data: { tag: "20261201.073517" } },
    venues: {
      good: {
        name: "Good",
        address: "London SE10 0QJ",
        geo: { lat: 51.49, lon: 0.01 },
        data: "/datasets/venues/good.json",
      },
      broken: { name: "Broken" },
      elsewhere: {
        name: "Elsewhere",
        address: "x",
        data: "https://evil.example/datasets/venues/x.json",
      },
    },
  });

  test("a changed licence fails the whole index", () => {
    const result = indexSchema.safeParse({
      ...validIndex(),
      licence: "CC BY-NC 4.0",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toContain("Licence changed");
  });

  test("a malformed entry only affects that venue", () => {
    const index = indexSchema.parse(validIndex());
    expect(parseIndexVenue(index, "good").kind).toBe("venue");
    expect(parseIndexVenue(index, "broken").kind).toBe("invalid");
    expect(parseIndexVenue(index, "nowhere").kind).toBe("missing");
  });

  test("a data path pointing elsewhere is invalid", () => {
    const index = indexSchema.parse(validIndex());
    expect(parseIndexVenue(index, "elsewhere").kind).toBe("invalid");
  });

  test("'missing' isn't fooled by inherited object keys", () => {
    const index = indexSchema.parse(validIndex());
    expect(parseIndexVenue(index, "toString").kind).toBe("missing");
  });
});
