import { describe, expect, test } from "vitest";
import { screeningWindow } from "./time-of-day";

const iso = (w: { from: Date; to: Date } | null) =>
  w && { from: w.from.toISOString(), to: w.to.toISOString() };

// A moment before every date we query, so "already started" doesn't apply.
const EARLIER = new Date("2026-01-01T00:00:00Z");

describe("screeningWindow", () => {
  test("whole London day in winter (GMT)", () => {
    expect(iso(screeningWindow({ date: "2026-12-01", now: EARLIER }))).toEqual({
      from: "2026-12-01T00:00:00.000Z",
      to: "2026-12-02T00:00:00.000Z",
    });
  });

  test("whole London day in summer (BST) is shifted by an hour in UTC", () => {
    expect(iso(screeningWindow({ date: "2026-07-01", now: EARLIER }))).toEqual({
      from: "2026-06-30T23:00:00.000Z",
      to: "2026-07-01T23:00:00.000Z",
    });
  });

  test("each time of day", () => {
    const at = (timeOfDay: "morning" | "afternoon" | "evening" | "late") =>
      iso(screeningWindow({ date: "2026-12-01", timeOfDay, now: EARLIER }));
    expect(at("morning")).toEqual({
      from: "2026-12-01T00:00:00.000Z",
      to: "2026-12-01T12:00:00.000Z",
    });
    expect(at("afternoon")).toEqual({
      from: "2026-12-01T12:00:00.000Z",
      to: "2026-12-01T17:00:00.000Z",
    });
    expect(at("evening")).toEqual({
      from: "2026-12-01T17:00:00.000Z",
      to: "2026-12-01T21:00:00.000Z",
    });
    expect(at("late")).toEqual({
      from: "2026-12-01T21:00:00.000Z",
      to: "2026-12-02T00:00:00.000Z",
    });
  });

  test("today: screenings that have already started are excluded", () => {
    const now = new Date("2026-12-01T15:20:00Z");
    expect(iso(screeningWindow({ date: "2026-12-01", now }))).toEqual({
      from: "2026-12-01T15:20:00.000Z",
      to: "2026-12-02T00:00:00.000Z",
    });
  });

  test("returns null when the chosen time of day has already passed", () => {
    const now = new Date("2026-12-01T15:20:00Z");
    expect(
      screeningWindow({ date: "2026-12-01", timeOfDay: "morning", now }),
    ).toBeNull();
  });

  test("returns null for a date in the past", () => {
    const now = new Date("2026-12-05T10:00:00Z");
    expect(screeningWindow({ date: "2026-12-01", now })).toBeNull();
  });
});
