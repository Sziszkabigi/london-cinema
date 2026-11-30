import { describe, expect, test } from "vitest";
import { mergeFilmShowings, sortableTitle } from "./films-list";
import type { FilmSummary } from "./listings";

const film = (slug: string, title: string): FilmSummary => ({
  slug,
  title,
  releaseYear: null,
  runtimeMinutes: null,
  certificate: null,
  posterPath: null,
});

describe("sortableTitle", () => {
  test("ignores a leading article", () => {
    expect(sortableTitle("The Godfather")).toBe("godfather");
    expect(sortableTitle("A Matter of Life and Death")).toBe(
      "matter of life and death",
    );
    expect(sortableTitle("Theatre Camp")).toBe("theatre camp");
  });
});

describe("mergeFilmShowings", () => {
  const counts = [
    { film: film("matrix", "The Matrix"), cinemaCount: 2 },
    { film: film("alien", "Alien"), cinemaCount: 2 },
    { film: film("paddington", "Paddington 2"), cinemaCount: 3 },
    { film: film("gone", "Gone Film"), cinemaCount: 1 },
  ];
  const next = [
    {
      filmSlug: "alien",
      startsAt: new Date("2026-12-01T18:45:00Z"),
      venueName: "PCC",
    },
    {
      filmSlug: "matrix",
      startsAt: new Date("2026-12-01T16:00:00Z"),
      venueName: "PCC",
    },
    {
      filmSlug: "paddington",
      startsAt: new Date("2026-12-01T10:30:00Z"),
      venueName: "Everyman",
    },
  ];
  const result = mergeFilmShowings(counts, next);

  test("sorts by title, ignoring 'The'", () => {
    expect(result.map((r) => r.film.title)).toEqual([
      "Alien",
      "The Matrix",
      "Paddington 2",
    ]);
  });

  test("attaches the next screening", () => {
    expect(result[2].next).toEqual({
      startsAt: new Date("2026-12-01T10:30:00Z"),
      venueName: "Everyman",
    });
  });

  test("leaves out films with no upcoming screening", () => {
    expect(result.some((r) => r.film.slug === "gone")).toBe(false);
  });
});
