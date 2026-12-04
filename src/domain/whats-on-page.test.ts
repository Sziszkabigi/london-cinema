import { describe, expect, it } from "vitest";
import type { Showtime, VenueSummary } from "./listings";
import {
  CINEMAS_PER_FILM,
  FILM_CINEMAS_PER_PAGE,
  FILMS_PER_PAGE,
  filmCinemaPage,
  orderVenueShowtimes,
  pageCount,
  pageNumbers,
  pageOf,
  pagePosition,
  rankFilms,
  rankVenues,
  shownCinemaCount,
} from "./whats-on-page";

const film = (filmId: number, title: string, screenings: number) => ({
  filmId,
  title,
  screenings,
});
const venue = (venueId: number, name: string, screenings: number) => ({
  filmId: 1,
  venueId,
  name,
  screenings,
});

describe("rankFilms", () => {
  it("most matching screenings first", () => {
    const ranked = rankFilms([
      film(1, "A", 2),
      film(2, "B", 9),
      film(3, "C", 5),
    ]);
    expect(ranked.map((f) => f.filmId)).toEqual([2, 3, 1]);
  });

  it("equal counts: by title, ignoring case and accents (en-GB)", () => {
    const ranked = rankFilms([
      film(1, "Zodiac", 3),
      film(2, "amélie", 3),
      film(3, "Alien", 3),
      film(4, "Brazil", 3),
    ]);
    expect(ranked.map((f) => f.title)).toEqual([
      "Alien",
      "amélie",
      "Brazil",
      "Zodiac",
    ]);
  });

  it("equal counts and titles: by film id (stable)", () => {
    const ranked = rankFilms([film(9, "Twin", 1), film(4, "Twin", 1)]);
    expect(ranked.map((f) => f.filmId)).toEqual([4, 9]);
  });

  it("is deterministic whatever order the rows arrive in", () => {
    const rows = [
      film(1, "B", 2),
      film(2, "A", 2),
      film(3, "A", 2),
      film(4, "C", 7),
    ];
    const expected = rankFilms(rows).map((f) => f.filmId);
    expect(expected).toEqual([4, 2, 3, 1]);
    expect(rankFilms([...rows].reverse()).map((f) => f.filmId)).toEqual(
      expected,
    );
  });
});

describe("rankVenues", () => {
  it("most screenings, then name, then venue id", () => {
    const ranked = rankVenues([
      venue(5, "Vue Islington", 2),
      venue(3, "BFI Southbank", 2),
      venue(7, "Prince Charles", 4),
      venue(2, "BFI Southbank", 2),
    ]);
    expect(ranked.map((v) => v.venueId)).toEqual([7, 2, 3, 5]);
  });
});

describe("rankVenues is deterministic", () => {
  it("the same order whatever order the rows arrive in", () => {
    const rows = [
      venue(4, "Vue Islington", 1),
      venue(2, "BFI Southbank", 3),
      venue(9, "BFI Southbank", 1),
      venue(1, "Arthouse", 1),
      venue(3, "BFI Southbank", 1),
    ];
    const expected = [2, 1, 3, 9, 4];
    expect(rankVenues(rows).map((v) => v.venueId)).toEqual(expected);
    expect(rankVenues([...rows].reverse()).map((v) => v.venueId)).toEqual(
      expected,
    );
  });
});

describe("pages", () => {
  it("20 films per page; at least one page", () => {
    expect(FILMS_PER_PAGE).toBe(20);
    expect(pageCount(0)).toBe(1);
    expect(pageCount(20)).toBe(1);
    expect(pageCount(21)).toBe(2);
    expect(pageCount(71)).toBe(4);
  });

  it("pageOf slices the ranked list without overlaps or gaps", () => {
    const ranked = Array.from({ length: 45 }, (_, i) => i);
    const pages = [1, 2, 3].map((p) => pageOf(ranked, p));
    expect(pages.map((p) => p.length)).toEqual([20, 20, 5]);
    expect(pages.flat()).toEqual(ranked);
    expect(pageOf(ranked, 4)).toEqual([]);
  });

  it("pagePosition: 'Showing 21–40 of 71'", () => {
    expect(pagePosition(1, 71)).toEqual({ first: 1, last: 20 });
    expect(pagePosition(2, 71)).toEqual({ first: 21, last: 40 });
    expect(pagePosition(4, 71)).toEqual({ first: 61, last: 71 });
    expect(pagePosition(1, 0)).toEqual({ first: 0, last: 0 });
  });

  it("pageNumbers: all up to 7, then first, last and around the current", () => {
    expect(pageNumbers(1, 4)).toEqual([1, 2, 3, 4]);
    expect(pageNumbers(1, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(pageNumbers(5, 12)).toEqual([1, "gap", 4, 5, 6, "gap", 12]);
    expect(pageNumbers(1, 12)).toEqual([1, 2, "gap", 12]);
    expect(pageNumbers(12, 12)).toEqual([1, "gap", 11, 12]);
    expect(pageNumbers(3, 12)).toEqual([1, 2, 3, 4, "gap", 12]);
  });
});

describe("shownCinemaCount", () => {
  it("at most 6 without a cinema selection (whatever other filters)", () => {
    expect(CINEMAS_PER_FILM).toBe(6);
    expect(shownCinemaCount(66, false)).toBe(6);
    expect(shownCinemaCount(6, false)).toBe(6);
    expect(shownCinemaCount(3, false)).toBe(3);
  });

  it("all selected cinemas with matching screenings, no limit", () => {
    expect(shownCinemaCount(14, true)).toBe(14);
    expect(shownCinemaCount(20, true)).toBe(20);
  });
});

describe("orderVenueShowtimes", () => {
  const v = (slug: string): VenueSummary => ({
    slug,
    name: slug,
    chain: null,
    area: null,
    neighbourhood: null,
  });
  const s = (id: number, iso: string): Showtime => ({
    id,
    startsAt: new Date(iso),
    bookingUrl: null,
    soldOut: false,
    formats: [],
    subtitled: false,
    audioDescribed: false,
    hardOfHearing: false,
    relaxed: false,
    babyFriendly: false,
    notes: null,
  });

  it("venues in ranking order, showtimes by time then id", () => {
    const result = orderVenueShowtimes(
      ["b", "a"],
      [
        { venue: v("a"), showtime: s(3, "2026-12-03T20:00:00Z") },
        { venue: v("b"), showtime: s(2, "2026-12-03T21:00:00Z") },
        { venue: v("b"), showtime: s(1, "2026-12-03T18:00:00Z") },
        { venue: v("a"), showtime: s(4, "2026-12-03T20:00:00Z") },
      ],
    );
    expect(result.map((r) => r.venue.slug)).toEqual(["b", "a"]);
    expect(result[0].showtimes.map((x) => x.id)).toEqual([1, 2]);
    expect(result[1].showtimes.map((x) => x.id)).toEqual([3, 4]);
  });

  it("leaves out ranked venues without rows", () => {
    expect(orderVenueShowtimes(["x"], [])).toEqual([]);
  });
});

describe("filmCinemaPage (a film's page, Stage 8)", () => {
  const ranked = Array.from({ length: 21 }, (_, i) => `cinema-${i + 1}`);

  it("15 cinemas per page, in ranking order, without overlaps", () => {
    expect(FILM_CINEMAS_PER_PAGE).toBe(15);
    const one = filmCinemaPage(ranked, 1, false);
    const two = filmCinemaPage(ranked, 2, false);
    expect(one.pageCount).toBe(2);
    expect(one.onPage).toEqual(ranked.slice(0, 15));
    expect(two.onPage).toEqual(ranked.slice(15));
    expect(filmCinemaPage(ranked, 3, false).onPage).toEqual([]);
    expect(filmCinemaPage(ranked.slice(0, 15), 1, false).pageCount).toBe(1);
    expect(filmCinemaPage([], 1, false)).toEqual({ onPage: [], pageCount: 1 });
  });

  it("selected cinemas: all of them on one page, no 15 limit", () => {
    expect(filmCinemaPage(ranked.slice(0, 20), 1, true)).toEqual({
      onPage: ranked.slice(0, 20),
      pageCount: 1,
    });
    expect(filmCinemaPage(ranked, 2, true).onPage).toEqual([]);
  });
});
