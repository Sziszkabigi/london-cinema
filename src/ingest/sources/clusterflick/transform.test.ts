import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { parseVenueFile, type VenueFile } from "./schema";
import { type IncomingScreening, transformVenueFile } from "./transform";

const VENUE = "test-venue";
const now = new Date("2026-12-01T09:00:00Z");
const T = Date.parse("2026-12-05T19:30:00Z"); // a future start time

// --- builders for raw (pre-validation) records ------------------------------

type Raw = Record<string, unknown>;
const perf = (overrides: Raw = {}): Raw => ({
  time: T,
  screen: "1",
  notes: "",
  bookingUrl: "https://tickets.example/a",
  status: {},
  accessibility: {},
  format: {},
  occasions: {},
  ...overrides,
});
const show = (overrides: Raw = {}): Raw => ({
  showingId: `${VENUE}-1`,
  title: "Alien",
  url: "https://cinema.example/alien",
  category: "movie",
  overview: { categories: [], directors: [], actors: [] },
  performances: [perf()],
  themoviedb: { id: 348 },
  ...overrides,
});

function file(showings: Raw[]): VenueFile {
  const parsed = parseVenueFile(showings);
  if (!parsed.ok) throw new Error(parsed.error);
  expect(parsed.file.rejections).toEqual([]);
  return parsed.file;
}
const run = (showings: Raw[], at = now) =>
  transformVenueFile({ venueSourceId: VENUE, file: file(showings), now: at });
const refs = (screenings: IncomingScreening[]) =>
  screenings.map((s) => s.sourceRef);

// --- real fixtures ------------------------------------------------------------

describe("real fixtures", () => {
  test.each([
    "odeon.co.uk-greenwich",
    "bfi.org.uk-southbank",
    "princecharlescinema.com",
    "picturehouses.com-the-ritzy",
  ])("%s transforms with unique, screen-free identities", (venue) => {
    const raw: unknown = JSON.parse(
      readFileSync(join(__dirname, "fixtures/venues", `${venue}.json`), "utf8"),
    );
    const parsed = parseVenueFile(raw);
    if (!parsed.ok) throw new Error(parsed.error);
    const { screenings, stats } = transformVenueFile({
      venueSourceId: venue,
      file: parsed.file,
      now: new Date("2026-12-01T00:00:00Z"),
    });
    expect(screenings.length).toBeGreaterThan(0);
    expect(new Set(refs(screenings)).size).toBe(screenings.length);
    for (const s of screenings) {
      expect(s.sourceRef.startsWith(`${venue}/`)).toBe(true);
      // <venue>/<showingId>/<time>/<variant>: the screen never appears.
      const [, , time, variant] = s.sourceRef.split("/");
      expect(Number(time)).toBe(s.startsAt.getTime());
      expect(variant).toMatch(/^[a-z0-9-]+(\+[a-z]+)*$/);
      // Exactly four parts, and the last is the variant, not the screen.
      expect(s.sourceRef.split("/")).toHaveLength(4);
      if (s.screen) expect(variant).not.toBe(s.screen.toLowerCase());
    }
    expect(stats.screenings).toBe(screenings.length);
    expect(
      stats.past + stats.tooFarAhead + stats.merged + stats.screenings,
    ).toBe(stats.performances);
  });
});

// --- identity stability across releases --------------------------------------

describe("identity is stable across releases", () => {
  const base = [
    show({
      performances: [
        perf(),
        perf({ time: T + 3_600_000, screen: "2" }),
        perf({ format: { presentation: "imax" }, screen: "IMAX" }),
      ],
    }),
    show({
      showingId: `${VENUE}-2`,
      title: "Dune",
      themoviedb: { id: 693134 },
      performances: [perf({ accessibility: { audioDescription: true } })],
    }),
  ];
  const before = refs(run(base).screenings);

  test("when booking URLs change", () => {
    const changed = base.map((s) => ({
      ...s,
      performances: (s.performances as Raw[]).map((p, i) => ({
        ...p,
        bookingUrl: `https://new-ticketing.example/session/${i}`,
      })),
    }));
    expect(refs(run(changed).screenings)).toEqual(before);
  });

  test("when records arrive in a different order", () => {
    const shuffled = [...base].reverse().map((s) => ({
      ...s,
      performances: [...(s.performances as Raw[])].reverse(),
    }));
    expect(run(shuffled).screenings).toEqual(run(base).screenings);
  });

  test("when screens are renamed or missing", () => {
    const renamed = base.map((s) => ({
      ...s,
      performances: (s.performances as Raw[]).map((p, i) =>
        i % 2 ? { ...p, screen: `Screen ${i}` } : { ...p, screen: undefined },
      ),
    }));
    expect(refs(run(renamed).screenings)).toEqual(before);
  });

  test("when availability changes", () => {
    const soldOut = base.map((s) => ({
      ...s,
      performances: (s.performances as Raw[]).map((p) => ({
        ...p,
        status: { soldOut: true },
      })),
    }));
    const after = run(soldOut).screenings;
    expect(refs(after)).toEqual(before);
    expect(after.every((s) => s.soldOut)).toBe(true);
  });

  test("when notes or the title's spacing change", () => {
    const edited = base.map((s) => ({
      ...s,
      title: `  ${String(s.title)}  `,
      performances: (s.performances as Raw[]).map((p) => ({
        ...p,
        notes: "Laser projection\nRecliner seating",
      })),
    }));
    expect(refs(run(edited).screenings)).toEqual(before);
  });

  test("when a same-time screening with another variant is added or removed", () => {
    const with4dx = [
      {
        ...base[0],
        performances: [
          ...(base[0].performances as Raw[]),
          perf({
            format: { presentation: "4dx", dimension: "3d" },
            screen: "4DX",
          }),
        ],
      },
      base[1],
    ];
    const added = refs(run(with4dx).screenings);
    expect(added).toEqual(expect.arrayContaining(before));
    expect(added).toHaveLength(before.length + 1);
    // ...and removing it again restores exactly the original set.
    expect(refs(run(base).screenings)).toEqual(before);
  });

  test("when a same-time copy with the same variant is added or removed", () => {
    const withCopy = [
      {
        ...base[0],
        performances: [
          ...(base[0].performances as Raw[]),
          perf({ screen: "7", bookingUrl: "https://tickets.example/z" }),
        ],
      },
      base[1],
    ];
    const { screenings, stats } = run(withCopy);
    expect(refs(screenings)).toEqual(before);
    expect(stats.merged).toBe(1);
  });
});

// --- meaningful differences and merging --------------------------------------

describe("same showing, same time", () => {
  test("different formats stay separate screenings", () => {
    const { screenings } = run([
      show({
        performances: [
          perf(),
          perf({ format: { presentation: "4dx", dimension: "3d" } }),
          perf({ format: { presentation: "screenx" } }),
          perf({ format: { presentation: "imax" } }),
        ],
      }),
    ]);
    expect(screenings.map((s) => s.sourceRef.split("/")[3]).sort()).toEqual([
      "3d-4dx",
      "imax",
      "screenx",
      "standard",
    ]);
  });

  test("different accessibility stays separate", () => {
    const { screenings } = run([
      show({
        performances: [
          perf(),
          perf({ accessibility: { audioDescription: true } }),
          perf({
            accessibility: { audioDescription: true, babyFriendly: true },
          }),
        ],
      }),
    ]);
    expect(screenings.map((s) => s.sourceRef.split("/")[3]).sort()).toEqual([
      "standard",
      "standard+ad",
      "standard+ad+baby",
    ]);
  });

  test("equivalent copies merge; available booking links win", () => {
    const { screenings, stats } = run([
      show({
        performances: [
          perf({
            screen: "1",
            bookingUrl: "https://t.example/a",
            status: { soldOut: true },
          }),
          perf({ screen: "2", bookingUrl: "https://t.example/b" }),
          perf({
            screen: "3",
            bookingUrl: "https://t.example/c",
            notes: "Laser",
          }),
        ],
      }),
    ]);
    expect(screenings).toHaveLength(1);
    expect(stats.merged).toBe(2);
    expect(screenings[0]).toMatchObject({
      soldOut: false, // not every copy is sold out
      bookingUrl: "https://t.example/b", // available, then by URL
      screen: "2",
    });
  });

  test("an available copy without a link beats a sold-out copy with one", () => {
    const [merged] = run([
      show({
        performances: [
          perf({
            bookingUrl: "https://t.example/a",
            status: { soldOut: true },
          }),
          perf({ bookingUrl: "javascript:alert(1)" }),
        ],
      }),
    ]).screenings;
    expect(merged).toMatchObject({ soldOut: false, bookingUrl: null });
  });

  test("a merged available screening never links to a sold-out copy's booking page", () => {
    // Every combination of up to three copies, in every order.
    const kinds = [
      { status: {}, bookingUrl: "https://t.example/avail" },
      { status: {}, bookingUrl: "not a url" }, // available, no usable link
      { status: { soldOut: true }, bookingUrl: "https://t.example/sold" },
    ];
    const combos: Raw[][] = [];
    for (const a of kinds)
      for (const b of kinds) {
        combos.push([perf(a), perf({ ...b, screen: "2" })]);
        for (const c of kinds) {
          combos.push([
            perf(a),
            perf({ ...b, screen: "2" }),
            perf({ ...c, screen: "3" }),
          ]);
        }
      }
    for (const copies of combos) {
      for (const order of [copies, [...copies].reverse()]) {
        const [merged] = run([show({ performances: order })]).screenings;
        if (!merged.soldOut) {
          expect(merged.bookingUrl).not.toBe("https://t.example/sold");
        }
        const anyAvailableLink = order.some(
          (p) =>
            !(p.status as Raw).soldOut &&
            p.bookingUrl === "https://t.example/avail",
        );
        if (anyAvailableLink)
          expect(merged.bookingUrl).toBe("https://t.example/avail");
      }
    }
  });

  test("sold out only when every copy is", () => {
    const [merged] = run([
      show({
        performances: [
          perf({ status: { soldOut: true } }),
          perf({ status: { soldOut: true }, screen: "2" }),
        ],
      }),
    ]).screenings;
    expect(merged.soldOut).toBe(true);
  });
});

// --- programmes (double bills) ---------------------------------------------------

describe("programmes", () => {
  const doubleBill = (overrides: Raw = {}) =>
    show({
      showingId: `${VENUE}-db1`,
      title: "Blade Runner: Double Feature",
      category: "multiple-movies",
      themoviedb: undefined,
      themoviedbs: [{ id: 335984 }, { id: 78 }],
      ...overrides,
    });

  test("standalone, keyed by the venue's event; never a component's TMDB id", () => {
    const [s] = run([doubleBill()]).screenings;
    expect(s.film).toMatchObject({
      kind: "programme",
      identityKey: `programme:clusterflick/${VENUE}/${VENUE}-db1`,
      tmdbId: null,
      componentTmdbIds: [78, 335984],
    });
  });

  test("a single themoviedb on a programme is ignored", () => {
    const [s] = run([doubleBill({ themoviedb: { id: 78 } })]).screenings;
    expect(s.film.tmdbId).toBeNull();
  });

  test("different programmes with the same films are not merged", () => {
    const screenings = run([
      doubleBill(),
      doubleBill({
        showingId: `${VENUE}-db2`,
        title: "Blade Runner All-Nighter",
        performances: [perf({ time: T + 86_400_000 })],
      }),
    ]).screenings;
    expect(new Set(screenings.map((s) => s.film.identityKey)).size).toBe(2);
  });

  test("programmes with the same title are not merged either", () => {
    const screenings = run([
      doubleBill({
        title: "Kung Fu Double Bill",
        themoviedbs: [{ id: 1 }, { id: 2 }],
      }),
      doubleBill({
        showingId: `${VENUE}-db9`,
        title: "Kung Fu Double Bill",
        themoviedbs: [{ id: 3 }, { id: 4 }],
        performances: [perf({ time: T + 86_400_000 })],
      }),
    ]).screenings;
    expect(new Set(screenings.map((s) => s.film.identityKey)).size).toBe(2);
  });

  test("the same programme keeps its identity when renamed or re-matched", () => {
    const before = run([doubleBill()]).screenings[0];
    const after = run([
      doubleBill({
        title: "Blade Runner Double Bill",
        themoviedbs: [{ id: 78 }],
      }),
    ]).screenings[0];
    expect(after.film.identityKey).toBe(before.film.identityKey);
    expect(after.sourceRef).toBe(before.sourceRef);
  });

  test("without matched films, component ids are null", () => {
    const [s] = run([doubleBill({ themoviedbs: undefined })]).screenings;
    expect(s.film.componentTmdbIds).toBeNull();
  });
});

// --- films ---------------------------------------------------------------------

describe("film references", () => {
  test("matched films use the TMDB id; nothing else from TMDB", () => {
    const [s] = run([
      show({
        themoviedb: {
          id: 348,
          title: "Alien",
          summary: "...",
          releaseDate: "1979",
        },
        overview: {
          categories: ["Horror"],
          directors: ["Ridley Scott"],
          actors: [],
          year: "1979",
          duration: 7_020_000,
          classification: "15",
        },
      }),
    ]).screenings;
    expect(s.film).toEqual({
      identityKey: "tmdb:348",
      kind: "film",
      tmdbId: 348,
      componentTmdbIds: null,
      title: "Alien",
      runtimeMinutes: 117,
      certificate: "15",
    });
  });

  test("unmatched films use the normalised title (no runtime)", () => {
    const [s] = run([
      show({ title: "The Lost  Film!", themoviedb: undefined }),
    ]).screenings;
    expect(s.film).toMatchObject({
      identityKey: "title:the lost film",
      tmdbId: null,
      title: "The Lost Film!",
    });
  });

  test("generic titles are keyed by the venue's event: never merged", () => {
    const screenings = run([
      show({
        showingId: `${VENUE}-m1`,
        title: "Mystery Movie",
        themoviedb: undefined,
      }),
      show({
        showingId: `${VENUE}-m2`,
        title: "Mystery Movie",
        themoviedb: undefined,
        performances: [perf({ time: T + 86_400_000 })],
      }),
    ]).screenings;
    expect(screenings.map((s) => s.film.identityKey).sort()).toEqual([
      `event:clusterflick/${VENUE}/${VENUE}-m1`,
      `event:clusterflick/${VENUE}/${VENUE}-m2`,
    ]);
  });

  test("each screening keeps its venue's own runtime; identity ignores it", () => {
    const overview = (duration: number) => ({
      categories: [],
      directors: [],
      actors: [],
      duration,
    });
    const a = run([
      show({
        themoviedb: undefined,
        title: "Bear Hunt",
        overview: overview(3_180_000),
      }),
    ]).screenings[0];
    const b = run([
      show({
        themoviedb: undefined,
        title: "Bear Hunt",
        overview: overview(3_600_000),
      }),
    ]).screenings[0];
    expect(a.film.identityKey).toBe(b.film.identityKey);
    expect([a.runtimeMinutes, b.runtimeMinutes]).toEqual([53, 60]);
  });

  describe("shorts packages", () => {
    const shorts = (title: string, ids: number[], overrides: Raw = {}) =>
      show({
        category: "shorts",
        title,
        themoviedb: undefined,
        themoviedbs: ids.map((id) => ({ id })),
        ...overrides,
      });

    test("two or more matched films: keyed by the films, whatever the title", () => {
      const full = run([
        shorts(
          "We're Going on a Bear Hunt + The Tiger Who Came to Tea",
          [644120, 431591],
        ),
      ]).screenings[0];
      const cut = run([
        shorts(
          "We're Going on a Bear Hunt+Tiger Who Came to...",
          [431591, 644120],
        ),
      ]).screenings[0];
      expect(full.film.identityKey).toBe("package:431591+644120");
      expect(cut.film.identityKey).toBe(full.film.identityKey);
      expect(full.film).toMatchObject({
        tmdbId: null,
        componentTmdbIds: [431591, 644120],
      });
    });

    test("only one matched film is too thin: falls back to the title", () => {
      const [s] = run([
        shorts("The Snowman & The Snowman and the Snowdog", [185025]),
      ]).screenings;
      expect(s.film.identityKey).toBe(
        "title:the snowman and the snowman and the snowdog",
      );
      expect(s.film.componentTmdbIds).toEqual([185025]);
    });

    test("different matched films: different packages", () => {
      const a = run([shorts("Hamaguchi Shorts I", [487826, 524501])])
        .screenings[0];
      const b = run([shorts("Hamaguchi Shorts II", [404771, 381920])])
        .screenings[0];
      expect(a.film.identityKey).not.toBe(b.film.identityKey);
    });

    test("a generic-titled package with too few ids is keyed by its event", () => {
      const [s] = run([shorts("Surprise Shorts", [1])]).screenings;
      expect(s.film.identityKey).toMatch(/^event:/);
    });
  });

  test("a showing's identity doesn't depend on the other showings in the file", () => {
    const target = show({
      showingId: `${VENUE}-t`,
      title: "The Four",
      themoviedb: undefined,
    });
    const others = [
      show({
        showingId: `${VENUE}-o1`,
        title: "The Four",
        themoviedb: undefined,
        performances: [perf({ time: T + 3_600_000 })],
      }),
      show({
        showingId: `${VENUE}-o2`,
        title: "Mystery Movie",
        themoviedb: undefined,
        performances: [perf({ time: T + 7_200_000 })],
      }),
    ];
    const alone = run([target]).screenings.find((s) =>
      s.sourceRef.includes("-t/"),
    );
    const withOthers = run([...others, target]).screenings.find((s) =>
      s.sourceRef.includes("-t/"),
    );
    expect(withOthers?.film).toEqual(alone?.film);
  });

  test("a movie with several TMDB matches but no single one is unmatched", () => {
    const [s] = run([
      show({ themoviedb: undefined, themoviedbs: [{ id: 1 }, { id: 2 }] }),
    ]).screenings;
    expect(s.film.identityKey).toBe("title:alien");
  });

  test.each([
    [undefined, null],
    ["12a", "12A"],
    [" 15 ", "15"],
    ["TBC", null],
    ["Not yet rated", null],
  ])("certificate %s → %s", (classification, expected) => {
    const [s] = run([
      show({
        overview: { categories: [], directors: [], actors: [], classification },
      }),
    ]).screenings;
    expect(s.film.certificate).toBe(expected);
  });

  test.each([
    [undefined, null],
    [0, null],
    [5_400_000, 90],
    [100_000_000, null],
  ])("runtime %s ms → %s min", (duration, expected) => {
    const [s] = run([
      show({
        overview: { categories: [], directors: [], actors: [], duration },
      }),
    ]).screenings;
    expect(s.film.runtimeMinutes).toBe(expected);
  });
});

// --- hygiene (ADR 0003, decision 9) -------------------------------------------

describe("data hygiene", () => {
  test("past and far-future performances are dropped and counted", () => {
    const { screenings, stats } = run([
      show({
        performances: [
          perf({ time: now.getTime() - 60_000 }),
          perf({ time: now.getTime() + 401 * 86_400_000 }),
          perf(),
        ],
      }),
    ]);
    expect(screenings).toHaveLength(1);
    expect(stats).toMatchObject({ past: 1, tooFarAhead: 1, screenings: 1 });
  });

  test.each([
    ["javascript:alert(1)", null],
    ["data:text/html,hi", null],
    ["ftp://files.example/x", null],
    ["/book/123", null],
    ["not a url", null],
    [" https://t.example/ok ", "https://t.example/ok"],
    ["http://t.example/ok", "http://t.example/ok"],
  ])("booking URL %s → %s (screening kept)", (bookingUrl, expected) => {
    const { screenings, stats } = run([
      show({ performances: [perf({ bookingUrl })] }),
    ]);
    expect(screenings).toHaveLength(1);
    expect(screenings[0].bookingUrl).toBe(expected);
    expect(stats.unsafeBookingUrls).toBe(expected === null ? 1 : 0);
  });

  test("notes: lines joined, cleaned, de-duplicated and capped", () => {
    const [s] = run([
      show({
        performances: [
          perf({
            notes:
              "Laser\n\n  Telugu (Audio) \nLaser\u0007​\nWheelchair Accessible",
          }),
        ],
      }),
    ]).screenings;
    expect(s.notes).toBe("Laser · Telugu (Audio) · Wheelchair Accessible");

    const [long] = run([
      show({ performances: [perf({ notes: "x".repeat(500) })] }),
    ]).screenings;
    expect(long.notes).toHaveLength(200);
    expect(long.notes?.endsWith("…")).toBe(true);

    const [none] = run([
      show({ performances: [perf({ notes: " \n " })] }),
    ]).screenings;
    expect(none.notes).toBeNull();
  });

  test("formats: source, presentation and 3D; 2D isn't stored", () => {
    const [s] = run([
      show({
        performances: [
          perf({
            format: { source: "70mm", presentation: "IMAX", dimension: "2d" },
          }),
        ],
      }),
    ]).screenings;
    expect(s.formats).toEqual(["70mm", "imax"]);
    const [d] = run([
      show({ performances: [perf({ format: { dimension: "3d" } })] }),
    ]).screenings;
    expect(d.formats).toEqual(["3d"]);
  });

  test("accessibility flags map; dogFriendly is ignored", () => {
    const [s] = run([
      show({
        performances: [
          perf({
            accessibility: {
              audioDescription: true,
              hardOfHearing: true,
              subtitled: true,
              relaxed: true,
              babyFriendly: true,
              dogFriendly: true,
            },
          }),
        ],
      }),
    ]).screenings;
    expect(s).toMatchObject({
      audioDescribed: true,
      hardOfHearing: true,
      subtitled: true,
      relaxed: true,
      babyFriendly: true,
    });
    expect(s).not.toHaveProperty("dogFriendly");
  });

  test("occasions map to our ids, in a fixed order", () => {
    const [s] = run([
      show({
        performances: [
          perf({
            occasions: {
              preview: true,
              qAndA: { guests: ["Someone"] },
              intro: true,
              liveScore: true,
            },
          }),
        ],
      }),
    ]).screenings;
    expect(s.occasions).toEqual(["intro", "q-and-a", "live-score", "preview"]);
  });

  test("screens are kept internally (cleaned), or null when missing", () => {
    const [a] = run([
      show({ performances: [perf({ screen: "  Screen\t2 " })] }),
    ]).screenings;
    expect(a.screen).toBe("Screen 2");
    const [b] = run([
      show({ performances: [perf({ screen: undefined })] }),
    ]).screenings;
    expect(b.screen).toBeNull();
  });
});
