import { describe, expect, test } from "vitest";
import { packageKey, titleKey } from "@/domain/film-keys";
import {
  collectFilmCandidates,
  type ExistingFilm,
  identityWarnings,
  type FilmCandidate,
  planFilms,
  uniqueSlug,
} from "./film-identity";
import type { FilmRef } from "./sources/clusterflick/transform";

const film = (overrides: Partial<FilmRef> = {}): FilmRef => ({
  identityKey: "tmdb:348",
  kind: "film",
  tmdbId: 348,
  componentTmdbIds: null,
  title: "Alien",
  runtimeMinutes: 117,
  certificate: "15",
  ...overrides,
});
const unmatched = (title: string, runtime: number | null = null): FilmRef =>
  film({
    identityKey: titleKey(title),
    tmdbId: null,
    title,
    runtimeMinutes: runtime,
  });
const programme = (showingId: string, title: string, ids: number[] | null) =>
  film({
    identityKey: `programme:clusterflick/pcc/${showingId}`,
    kind: "programme",
    tmdbId: null,
    componentTmdbIds: ids,
    title,
  });

const candidates = (...rows: [string, FilmRef][]): FilmCandidate[] =>
  collectFilmCandidates(rows.map(([sourceRef, f]) => ({ sourceRef, film: f })));

/** Plans with every venue that appears in the refs counted as processed. */
const plan = (
  cands: FilmCandidate[],
  existing: ExistingFilm[] = [],
  stored: [string, number][] = [],
  processed?: string[],
) =>
  planFilms({
    candidates: cands,
    existing,
    filmIdBySourceRef: new Map(stored),
    processedVenues: new Set(
      processed ??
        [...cands.flatMap((c) => c.sourceRefs), ...stored.map(([r]) => r)].map(
          (r) => r.split("/")[0],
        ),
    ),
  });

describe("new films", () => {
  test("slugs: title-tmdbId for matched films, title otherwise", () => {
    const result = plan(
      candidates(
        ["a/1/1/standard", film()],
        ["a/2/1/standard", unmatched("Secret Screening")],
        [
          "pcc/db/1/standard",
          programme("db", "Blade Runner: Double Feature", [78, 335984]),
        ],
      ),
    );
    expect(result.create.map((c) => [c.identityKey, c.slug, c.kind])).toEqual([
      [
        "programme:clusterflick/pcc/db",
        "blade-runner-double-feature",
        "programme",
      ],
      ["title:secret screening", "secret-screening", "film"],
      ["tmdb:348", "alien-348", "film"],
    ]);
  });

  test("programmes never get a TMDB id, only their component ids", () => {
    const [created] = plan(
      candidates([
        "pcc/db/1/standard",
        programme("db", "Double Bill", [78, 335984]),
      ]),
    ).create;
    expect(created).toMatchObject({
      tmdbId: null,
      componentTmdbIds: [78, 335984],
    });
  });

  test("taken slugs get -2, -3 (against existing rows and within the run)", () => {
    const result = plan(
      candidates(
        ["p/1/1/standard", programme("1", "Double Bill", null)],
        ["p/2/1/standard", programme("2", "Double Bill", null)],
      ),
      [
        {
          id: 1,
          identityKey: "title:double bill",
          kind: "film",
          slug: "double-bill",
        },
      ],
      [],
      ["p"],
    );
    expect(result.create.map((c) => c.slug)).toEqual([
      "double-bill-2",
      "double-bill-3",
    ]);
    expect(uniqueSlug("x", new Set())).toBe("x");
  });

  test("a title with no usable characters still gets a slug", () => {
    const [created] = plan(
      candidates(["a/1/1/standard", unmatched("???")]),
    ).create;
    expect(created.slug).toBe("film");
  });
});

/** A shorts package identified by its matched component films. */
const shortsPackage = (title: string, ids: number[], runtime: number | null) =>
  film({
    identityKey: packageKey(ids)!,
    tmdbId: null,
    componentTmdbIds: ids,
    title,
    runtimeMinutes: runtime,
    certificate: "U",
  });

describe("evidence tiers (one film per identity, whatever each venue reports)", () => {
  test("unmatched: same title at several venues is one film, runtimes aside", () => {
    const result = plan(
      candidates(
        ["odeon-a/x/1/standard", unmatched("The Four", 135)],
        ["odeon-b/x/1/standard", unmatched("THE FOUR", 130)],
      ),
    );
    expect(result.create).toHaveLength(1);
  });

  test("a shorts package: one film across chains, titles cut short, runtimes differing", () => {
    const result = plan(
      candidates(
        [
          "picturehouse-a/1/1/standard",
          shortsPackage(
            "We're Going on a Bear Hunt + The Tiger Who Came To Tea",
            [431591, 644120],
            53,
          ),
        ],
        [
          "vue-b/2/1/standard",
          shortsPackage(
            "We're Going on a Bear Hunt + The Tiger Who Came to Tea",
            [644120, 431591],
            60,
          ),
        ],
        [
          "odeon-c/3/1/standard",
          shortsPackage(
            "We're Going on a Bear Hunt+Tiger Who Came to...",
            [431591, 644120],
            59,
          ),
        ],
      ),
    );
    expect(result.create).toHaveLength(1);
    expect(result.create[0]).toMatchObject({
      identityKey: "package:431591+644120",
      title: "We're Going on a Bear Hunt + The Tiger Who Came To Tea",
      runtimeMinutes: 53, // most common across the run's screenings
    });
  });
});

describe("review warnings (never automatic splits)", () => {
  test("runtimes far apart, or different certificates, under one identity", () => {
    const warnings = identityWarnings(
      candidates(
        ["a/1/1/standard", unmatched("Hay Fever", 126)],
        ["b/1/1/standard", unmatched("Hay Fever", 160)],
        ["c/1/1/standard", film({ ...unmatched("Rio"), certificate: "U" })],
        ["d/1/1/standard", film({ ...unmatched("Rio"), certificate: "15" })],
      ),
    );
    expect(warnings).toEqual([
      "title:hay fever: runtimes differ (126–160 min); check it's one film",
      "title:rio: certificates differ (15, U); check it's one film",
    ]);
  });

  test("a package whose titles look unrelated", () => {
    const warnings = identityWarnings(
      candidates(
        ["a/1/1/standard", shortsPackage("Hamaguchi Shorts", [1, 2], 90)],
        ["b/1/1/standard", shortsPackage("Festival Strand 3", [1, 2], 90)],
      ),
    );
    expect(warnings).toEqual([
      "package:1+2: titles look unrelated (festival, hamaguchi…); check it's one package",
    ]);
  });

  test("small differences, matched films and programmes raise nothing", () => {
    expect(
      identityWarnings(
        candidates(
          ["a/1/1/standard", shortsPackage("Bear Hunt + Tiger", [1, 2], 53)],
          ["b/1/1/standard", shortsPackage("Bear Hunt+Tiger...", [1, 2], 60)],
          ["c/1/1/standard", film({ runtimeMinutes: 100 })],
          ["d/1/1/standard", film({ runtimeMinutes: 160 })],
        ),
      ),
    ).toEqual([]);
  });
});

describe("details: the most common value wins", () => {
  test("title, runtime and certificate by frequency; ties to the shortest", () => {
    const [created] = plan(
      candidates(
        ["a/1/1/standard", film({ title: "Alien", runtimeMinutes: 117 })],
        [
          "b/1/1/standard",
          film({ title: "ALIEN (1979)", runtimeMinutes: 116 }),
        ],
        [
          "c/1/1/standard",
          film({ title: "Alien", runtimeMinutes: 117, certificate: null }),
        ],
        [
          "d/1/1/standard",
          film({ title: "Alien: 45th Anniversary", runtimeMinutes: null }),
        ],
      ),
    ).create;
    expect(created).toMatchObject({
      title: "Alien",
      runtimeMinutes: 117,
      certificate: "15",
    });
  });

  test("the result doesn't depend on input order", () => {
    const rows: [string, FilmRef][] = [
      ["a/1/1/standard", film({ title: "Alien" })],
      ["b/1/1/standard", film({ title: "Alien!" })],
      ["c/1/1/standard", unmatched("Secret Screening")],
    ];
    expect(plan(candidates(...rows))).toEqual(
      plan(candidates(...[...rows].reverse())),
    );
  });
});

describe("existing films", () => {
  test("same identity: details updated; plans never carry a slug change", () => {
    const result = plan(
      candidates(["a/1/1/standard", film({ title: "Alien (Director's Cut)" })]),
      [{ id: 10, identityKey: "tmdb:348", kind: "film", slug: "alien-348" }],
    );
    expect(result.create).toEqual([]);
    expect(result.update).toEqual([
      {
        id: 10,
        title: "Alien (Director's Cut)",
        runtimeMinutes: 117,
        certificate: "15",
        componentTmdbIds: null,
      },
    ]);
    expect(result.update[0]).not.toHaveProperty("slug");
  });
});

describe("continuity: URLs survive identity changes", () => {
  const secret: ExistingFilm = {
    id: 20,
    identityKey: titleKey("Alien"),
    kind: "film",
    slug: "alien",
  };

  test("an unmatched film gains a TMDB match: re-keyed, slug kept", () => {
    const result = plan(
      candidates(["a/1/1/standard", film()], ["a/1/2/standard", film()]),
      [secret],
      [
        ["a/1/1/standard", 20],
        ["a/1/2/standard", 20],
      ],
    );
    expect(result.create).toEqual([]);
    expect(result.adopt).toEqual([
      {
        id: 20,
        identityKey: "tmdb:348",
        tmdbId: 348,
        title: "Alien",
        runtimeMinutes: 117,
        certificate: "15",
      },
    ]);
    expect(result.adopt[0]).not.toHaveProperty("slug");
  });

  test("a venue corrects the title: same row, same URL", () => {
    const old: ExistingFilm = {
      id: 30,
      identityKey: titleKey("The Snowmam"),
      kind: "film",
      slug: "the-snowmam",
    };
    const result = plan(
      candidates(["odeon/x/1/standard", unmatched("The Snowman")]),
      [old],
      [["odeon/x/1/standard", 30]],
    );
    expect(result.adopt.map((a) => [a.id, a.identityKey])).toEqual([
      [30, titleKey("The Snowman")],
    ]);
    expect(result.create).toEqual([]);
  });

  test("a package gains another matched film: same row, same URL", () => {
    const old: ExistingFilm = {
      id: 40,
      identityKey: "package:1+2",
      kind: "film",
      slug: "shorts-night",
    };
    const result = plan(
      candidates([
        "v/p/1/standard",
        shortsPackage("Shorts Night", [1, 2, 3], 90),
      ]),
      [old],
      [["v/p/1/standard", 40]],
    );
    expect(result.adopt.map((a) => [a.id, a.identityKey])).toEqual([
      [40, "package:1+2+3"],
    ]);
  });

  test("a generic-title event that gains a TMDB match keeps its URL", () => {
    const old: ExistingFilm = {
      id: 50,
      identityKey: "event:clusterflick/pcc/pcc-77",
      kind: "film",
      slug: "mystery-movie",
    };
    const result = plan(
      candidates(["pcc/pcc-77/1/standard", film()]),
      [old],
      [["pcc/pcc-77/1/standard", 50]],
    );
    expect(result.adopt.map((a) => a.id)).toEqual([50]);
  });

  test("never by title alone: without shared screenings, nothing is adopted", () => {
    const result = plan(
      candidates(["b/9/1/standard", film()]),
      [secret],
      [["a/1/1/standard", 20]],
    );
    expect(result.adopt).toEqual([]);
    expect(result.create.map((c) => c.slug)).toEqual(["alien-348"]);
  });

  test("not while the old identity is still reported by another venue", () => {
    const result = plan(
      candidates(
        ["a/1/1/standard", film()],
        ["b/1/1/standard", unmatched("Alien")],
      ),
      [secret],
      [
        ["a/1/1/standard", 20],
        ["b/1/1/standard", 20],
      ],
    );
    expect(result.adopt).toEqual([]);
    expect(result.update.map((u) => u.id)).toEqual([20]); // b keeps the old row
    expect(result.create.map((c) => c.identityKey)).toEqual(["tmdb:348"]);
  });

  test("not while the old film has screenings at a venue this run didn't process", () => {
    const result = plan(
      candidates(["a/1/1/standard", film()]),
      [secret],
      [
        ["a/1/1/standard", 20],
        ["z/1/1/standard", 20],
      ],
      ["a"], // venue z wasn't processed (e.g. its download failed)
    );
    expect(result.adopt).toEqual([]);
  });

  test("the TMDB film already exists: no adoption, screenings move to it", () => {
    const result = plan(
      candidates(["a/1/1/standard", film()]),
      [
        secret,
        { id: 10, identityKey: "tmdb:348", kind: "film", slug: "alien-348" },
      ],
      [["a/1/1/standard", 20]],
    );
    expect(result.adopt).toEqual([]);
    expect(result.update.map((u) => u.id)).toEqual([10]);
  });

  test("programmes and matched films are never re-keyed or adopted", () => {
    const result = plan(
      candidates(
        ["p/1/1/standard", film()],
        ["p/1/2/standard", unmatched("Other")],
      ),
      [
        {
          id: 30,
          identityKey: "programme:clusterflick/p/1",
          kind: "programme",
          slug: "double-bill",
        },
        { id: 31, identityKey: "tmdb:999", kind: "film", slug: "other-999" },
      ],
      [
        ["p/1/1/standard", 30],
        ["p/1/2/standard", 31],
      ],
    );
    expect(result.adopt).toEqual([]);
    expect(result.create).toHaveLength(2);
  });

  test("a programme never adopts an unmatched film", () => {
    const result = plan(
      candidates([
        "p/1/1/standard",
        programme("1", "Alien + Aliens", [348, 679]),
      ]),
      [secret],
      [["p/1/1/standard", 20]],
    );
    expect(result.adopt).toEqual([]);
  });

  test("strongest evidence wins; each film and identity used at most once", () => {
    const result = plan(
      candidates(
        ["a/1/1/standard", film()],
        ["a/1/2/standard", film()],
        ["b/1/1/standard", film()],
        [
          "c/1/1/standard",
          film({ identityKey: "tmdb:1", tmdbId: 1, title: "Other" }),
        ],
      ),
      [
        { id: 20, identityKey: "title:alien", kind: "film", slug: "alien" },
        {
          id: 21,
          identityKey: "title:alien remastered",
          kind: "film",
          slug: "alien-remastered",
        },
      ],
      [
        ["a/1/1/standard", 21],
        ["a/1/2/standard", 21],
        ["b/1/1/standard", 20],
        ["c/1/1/standard", 21],
      ],
    );
    // tmdb:348 shares 2 screenings with film 21 (vs 1 for tmdb:1): it wins 21.
    expect(result.adopt.map((a) => [a.id, a.identityKey])).toEqual([
      [21, "tmdb:348"],
    ]);
    expect(result.create.map((c) => c.identityKey)).toEqual(["tmdb:1"]);
  });

  test("the adoption plan doesn't depend on input order", () => {
    const rows: [string, FilmRef][] = [
      ["a/1/1/standard", film()],
      [
        "c/1/1/standard",
        film({ identityKey: "tmdb:1", tmdbId: 1, title: "Other" }),
      ],
    ];
    const existing: ExistingFilm[] = [
      { id: 21, identityKey: "title:x", kind: "film", slug: "x" },
    ];
    const stored: [string, number][] = [
      ["a/1/1/standard", 21],
      ["c/1/1/standard", 21],
    ];
    expect(plan(candidates(...rows), existing, stored)).toEqual(
      plan(candidates(...[...rows].reverse()), existing, [...stored].reverse()),
    );
  });
});
