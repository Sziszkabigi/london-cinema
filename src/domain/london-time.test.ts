import { describe, expect, test } from "vitest";
import {
  addDays,
  dayOfWeek,
  londonDateOf,
  londonLocalToUtc,
} from "./london-time";

describe("londonLocalToUtc", () => {
  test("winter (GMT): London time equals UTC", () => {
    expect(londonLocalToUtc("2026-12-01", "19:30").toISOString()).toBe(
      "2026-12-01T19:30:00.000Z",
    );
  });

  test("summer (BST): London is one hour ahead of UTC", () => {
    expect(londonLocalToUtc("2026-07-01", "19:30").toISOString()).toBe(
      "2026-07-01T18:30:00.000Z",
    );
  });

  test("the days either side of the spring clock change (29 March 2026)", () => {
    expect(londonLocalToUtc("2026-03-28", "20:00").toISOString()).toBe(
      "2026-03-28T20:00:00.000Z",
    );
    expect(londonLocalToUtc("2026-03-29", "20:00").toISOString()).toBe(
      "2026-03-29T19:00:00.000Z",
    );
  });

  test("the days either side of the autumn clock change (25 October 2026)", () => {
    expect(londonLocalToUtc("2026-10-24", "20:00").toISOString()).toBe(
      "2026-10-24T19:00:00.000Z",
    );
    expect(londonLocalToUtc("2026-10-25", "20:00").toISOString()).toBe(
      "2026-10-25T20:00:00.000Z",
    );
  });

  test("late-night screenings stay on the right London date", () => {
    const instant = londonLocalToUtc("2026-07-01", "23:45");
    expect(instant.toISOString()).toBe("2026-07-01T22:45:00.000Z");
    expect(londonDateOf(instant)).toBe("2026-07-01");
  });

  test("rejects malformed input", () => {
    expect(() => londonLocalToUtc("01/12/2026", "19:30")).toThrow(/YYYY-MM-DD/);
    expect(() => londonLocalToUtc("2026-12-01", "7.30pm")).toThrow(/HH:MM/);
  });
});

describe("londonDateOf", () => {
  test("uses the London date, not the UTC date", () => {
    // 23:30 UTC on 30 June is already 00:30 on 1 July in London (BST).
    expect(londonDateOf(new Date("2026-06-30T23:30:00Z"))).toBe("2026-07-01");
    // In winter they agree.
    expect(londonDateOf(new Date("2026-12-31T23:30:00Z"))).toBe("2026-12-31");
  });
});

describe("addDays and dayOfWeek", () => {
  test("cross month and year boundaries", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  test("day of week (0 = Sunday)", () => {
    expect(dayOfWeek("2026-11-30")).toBe(1); // Monday
    expect(dayOfWeek("2026-12-05")).toBe(6); // Saturday
  });
});
