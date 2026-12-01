import { describe, expect, test } from "vitest";
import {
  type FilmSummary,
  groupFilmListings,
  type Showtime,
  type ShowtimeRow,
  type VenueSummary,
} from "./listings";

const film = (slug: string, title: string): FilmSummary => ({
  slug,
  title,
  releaseYear: null,
  runtimeMinutes: null,
  certificate: null,
  posterPath: null,
});
const venue = (slug: string, name: string): VenueSummary => ({
  slug,
  name,
  chain: null,
  area: null,
  neighbourhood: null,
});
let nextId = 1;
const showtime = (iso: string): Showtime => ({
  id: nextId++,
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

const dune = film("dune", "Dune: Part Two");
const alien = film("alien", "Alien");
const paddington = film("paddington", "Paddington 2");
const vue = venue("vue", "Vue Islington");
const bfi = venue("bfi", "BFI Southbank");

const row = (f: FilmSummary, v: VenueSummary, iso: string): ShowtimeRow => ({
  film: f,
  venue: v,
  showtime: showtime(iso),
});

describe("groupFilmListings", () => {
  const rows: ShowtimeRow[] = [
    row(dune, vue, "2026-12-01T20:15:00Z"),
    row(alien, bfi, "2026-12-01T20:30:00Z"),
    row(dune, bfi, "2026-12-01T18:00:00Z"),
    row(dune, vue, "2026-12-01T17:00:00Z"),
    row(paddington, vue, "2026-12-01T11:00:00Z"),
  ];
  const listings = groupFilmListings(rows);

  test("groups rows into film → venue → showtimes", () => {
    expect(listings.map((l) => l.film.slug)).toEqual([
      "dune",
      "alien",
      "paddington",
    ]);
    const duneListing = listings[0];
    expect(duneListing.showtimeCount).toBe(3);
    expect(duneListing.venues.map((v) => v.venue.slug)).toEqual(["bfi", "vue"]);
  });

  test("orders films by number of showtimes, then by title", () => {
    // Dune has 3; Alien and Paddington have 1 each, so alphabetical.
    expect(listings.map((l) => l.film.title)).toEqual([
      "Dune: Part Two",
      "Alien",
      "Paddington 2",
    ]);
  });

  test("orders venues by name and showtimes by time", () => {
    const vueTimes = listings[0].venues[1].showtimes.map((s) =>
      s.startsAt.toISOString(),
    );
    expect(vueTimes).toEqual([
      "2026-12-01T17:00:00.000Z",
      "2026-12-01T20:15:00.000Z",
    ]);
  });

  test("gives the same result whatever order the rows arrive in", () => {
    expect(groupFilmListings([...rows].reverse())).toEqual(listings);
  });

  test("returns an empty list for no rows", () => {
    expect(groupFilmListings([])).toEqual([]);
  });
});
