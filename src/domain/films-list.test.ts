import { describe, expect, test } from "vitest";
import {
  FILMS_LIST_PER_PAGE,
  type FilmsListEntry,
  filmsListPageOf,
  rankFilmsList,
  sortableTitle,
  withNextScreenings,
} from "./films-list";
import { pagePosition } from "./whats-on-page";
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

describe("Films list, paginated (Stage 9)", () => {
  const entry = (
    filmId: number,
    title: string,
    cinemaCount = 1,
  ): FilmsListEntry => ({
    filmId,
    film: film(`film-${filmId}`, title),
    cinemaCount,
  });
  const titles = (entries: FilmsListEntry[]) =>
    entries.map((e) => `${e.film.title}#${e.filmId}`);

  test("48 films per page", () => {
    expect(FILMS_LIST_PER_PAGE).toBe(48);
  });

  test("by title: leading articles, case, accents and numbers", () => {
    const ranked = rankFilmsList([
      entry(1, "Zodiac"),
      entry(2, "Paddington 10"),
      entry(3, "the Abyss"),
      entry(4, "Paddington 2"),
      entry(5, "An Education"),
      entry(6, "alien"),
      entry(7, "Élite Squad"),
      entry(8, "A Matter of Life and Death"),
      entry(9, "Theatre Camp"),
    ]);
    expect(titles(ranked)).toEqual([
      "the Abyss#3",
      "alien#6",
      "An Education#5",
      "Élite Squad#7",
      "A Matter of Life and Death#8",
      "Paddington 2#4",
      "Paddington 10#2",
      "Theatre Camp#9",
      "Zodiac#1",
    ]);
  });

  test("ties: the full title, then the film id, whatever the input order", () => {
    const entries = [
      entry(30, "Twin Film"),
      entry(4, "Thing"),
      entry(12, "Twin Film"),
      entry(9, "The Thing"),
      entry(21, "Amélie"),
      entry(20, "Amelie"),
    ];
    const expected = [
      "Amelie#20",
      "Amélie#21",
      "The Thing#9",
      "Thing#4",
      "Twin Film#12",
      "Twin Film#30",
    ];
    expect(titles(rankFilmsList(entries))).toEqual(expected);
    expect(titles(rankFilmsList([...entries].reverse()))).toEqual(expected);
    // The input isn't changed.
    expect(entries[0].filmId).toBe(30);
  });

  test("pages: 48, 48, the rest; past the last page, nothing", () => {
    const ranked = Array.from({ length: 100 }, (_, i) => i + 1);
    const first = filmsListPageOf(ranked, 1);
    expect(first.onPage).toEqual(ranked.slice(0, 48));
    expect(first.pageCount).toBe(3);
    expect(filmsListPageOf(ranked, 2).onPage).toEqual(ranked.slice(48, 96));
    expect(filmsListPageOf(ranked, 3).onPage).toEqual([97, 98, 99, 100]);
    expect(filmsListPageOf(ranked, 4).onPage).toEqual([]);
    // Every item on exactly one page.
    expect(
      [1, 2, 3].flatMap((page) => filmsListPageOf(ranked, page).onPage),
    ).toEqual(ranked);
  });

  test("page counts at the boundaries", () => {
    const pages = (n: number) =>
      filmsListPageOf(Array.from({ length: n }), 1).pageCount;
    expect(pages(0)).toBe(1);
    expect(pages(1)).toBe(1);
    expect(pages(48)).toBe(1);
    expect(pages(49)).toBe(2);
    expect(pages(96)).toBe(2);
    expect(pages(97)).toBe(3);
  });

  test("'Showing 49–96 of 165 films'", () => {
    expect(pagePosition(2, 165, FILMS_LIST_PER_PAGE)).toEqual({
      first: 49,
      last: 96,
    });
    expect(pagePosition(4, 165, FILMS_LIST_PER_PAGE)).toEqual({
      first: 145,
      last: 165,
    });
  });

  test("the page's films keep their order and get their next screening", () => {
    const onPage = [entry(7, "Alien", 3), entry(2, "Brazil", 1)];
    const result = withNextScreenings(onPage, [
      { filmId: 2, startsAt: new Date("2027-01-11T10:00:00Z"), venueName: "B" },
      { filmId: 7, startsAt: new Date("2027-01-12T18:00:00Z"), venueName: "A" },
    ]);
    expect(result).toEqual([
      {
        film: onPage[0].film,
        cinemaCount: 3,
        next: { startsAt: new Date("2027-01-12T18:00:00Z"), venueName: "A" },
      },
      {
        film: onPage[1].film,
        cinemaCount: 1,
        next: { startsAt: new Date("2027-01-11T10:00:00Z"), venueName: "B" },
      },
    ]);
  });

  test("a film without a next screening is left out", () => {
    expect(withNextScreenings([entry(1, "Alien")], [])).toEqual([]);
  });
});
