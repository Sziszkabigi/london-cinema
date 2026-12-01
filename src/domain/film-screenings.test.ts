import { describe, expect, test } from "vitest";
import { groupScreeningsByDay } from "./film-screenings";
import type { Showtime, VenueSummary } from "./listings";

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

const vue = venue("vue", "Vue Islington");
const bfi = venue("bfi", "BFI Southbank");

describe("groupScreeningsByDay", () => {
  const rows = [
    { venue: vue, showtime: showtime("2026-12-02T20:15:00Z") },
    { venue: vue, showtime: showtime("2026-12-01T17:00:00Z") },
    { venue: bfi, showtime: showtime("2026-12-01T20:30:00Z") },
    { venue: vue, showtime: showtime("2026-12-01T20:15:00Z") },
  ];
  const days = groupScreeningsByDay(rows);

  test("groups by date (ascending), then cinema (by name), then time", () => {
    expect(days.map((d) => d.date)).toEqual(["2026-12-01", "2026-12-02"]);
    expect(days[0].venues.map((v) => v.venue.slug)).toEqual(["bfi", "vue"]);
    expect(
      days[0].venues[1].showtimes.map((s) => s.startsAt.toISOString()),
    ).toEqual(["2026-12-01T17:00:00.000Z", "2026-12-01T20:15:00.000Z"]);
    expect(days.map((d) => d.showtimeCount)).toEqual([3, 1]);
  });

  test("uses the London date: 23:30 BST is still that day", () => {
    // 22:30 UTC on 1 July = 23:30 London; 23:30 UTC = 00:30 the next day.
    const summer = groupScreeningsByDay([
      { venue: vue, showtime: showtime("2026-07-01T22:30:00Z") },
      { venue: vue, showtime: showtime("2026-07-01T23:30:00Z") },
    ]);
    expect(summer.map((d) => d.date)).toEqual(["2026-07-01", "2026-07-02"]);
  });

  test("is independent of input order", () => {
    expect(groupScreeningsByDay([...rows].reverse())).toEqual(days);
  });

  test("returns no days for no screenings", () => {
    expect(groupScreeningsByDay([])).toEqual([]);
  });
});
