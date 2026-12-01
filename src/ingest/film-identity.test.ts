import { describe, expect, test } from "vitest";
import { titleKey } from "@/domain/film-keys";
import {
  collectFilmCandidates,
  type ExistingFilm,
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
    identityKey: titleKey(title, runtime),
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

describe("unmatched films with the same title", () => {
  test("same title and runtime at several venues: one film", () => {
    const result = plan(
      candidates(
        ["odeon-a/x/1/standard", unmatched("The Four", 135)],
        ["odeon-b/x/1/standard", unmatched("THE FOUR", 135)],
      ),
    );
    expect(result.create).toHaveLength(1);
  });

  test("a different runtime is evidence of a different film: kept apart", () => {
    const result = plan(
      candidates(
        ["ph/1/1/standard", unmatched("Bear Hunt", 53)],
        ["vue/2/1/standard", unmatched("Bear Hunt", 60)],
      ),
    );
    expect(result.create.map((c) => c.slug)).toEqual([
      "bear-hunt",
      "bear-hunt-2",
    ]);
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
    identityKey: titleKey("Alien", null),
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

  test("a venue corrects the runtime: same row, same URL", () => {
    const old: ExistingFilm = {
      id: 30,
      identityKey: titleKey("The Snowman", 52),
      kind: "film",
      slug: "the-snowman",
    };
    const result = plan(
      candidates(["odeon/x/1/standard", unmatched("The Snowman", 53)]),
      [old],
      [["odeon/x/1/standard", 30]],
    );
    expect(result.adopt.map((a) => [a.id, a.identityKey])).toEqual([
      [30, titleKey("The Snowman", 53)],
    ]);
    expect(result.create).toEqual([]);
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
