import { describe, expect, test } from "vitest";
import {
  badgeExpansion,
  dayOptions,
  describeDay,
  formatLondonTime,
  formatRuntime,
  formatShortDayTime,
  sharedNote,
  showtimeBadges,
} from "./display";
import type { Showtime } from "./listings";

describe("formatLondonTime", () => {
  test("shows London time in winter and summer", () => {
    expect(formatLondonTime(new Date("2026-12-01T19:30:00Z"))).toBe("19:30");
    expect(formatLondonTime(new Date("2026-07-01T18:30:00Z"))).toBe("19:30");
  });

  test("uses a 24-hour clock with leading zeros", () => {
    expect(formatLondonTime(new Date("2026-12-01T09:05:00Z"))).toBe("09:05");
    expect(formatLondonTime(new Date("2026-12-01T00:15:00Z"))).toBe("00:15");
  });
});

describe("formatRuntime", () => {
  test.each([
    [166, "2h 46m"],
    [120, "2h"],
    [45, "45m"],
  ])("%i minutes → %s", (minutes, expected) => {
    expect(formatRuntime(minutes)).toBe(expected);
  });
});

describe("dayOptions", () => {
  test("Today, Tomorrow, then weekdays", () => {
    const days = dayOptions("2026-11-30", 4);
    expect(days.map((d) => d.label)).toEqual([
      "Today",
      "Tomorrow",
      "Wed",
      "Thu",
    ]);
    expect(days.map((d) => d.date)).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
    ]);
    expect(days[2].dayMonth).toBe("2 Dec");
    expect(days[2].fullLabel).toBe("Wednesday 2 December");
  });
});

describe("formatShortDayTime", () => {
  const today = "2026-11-30";
  test("Today, Tomorrow, then short weekday and date, in London time", () => {
    expect(formatShortDayTime(new Date("2026-11-30T17:15:00Z"), today)).toBe(
      "Today, 17:15",
    );
    expect(formatShortDayTime(new Date("2026-12-01T13:00:00Z"), today)).toBe(
      "Tomorrow, 13:00",
    );
    expect(formatShortDayTime(new Date("2026-12-02T13:00:00Z"), today)).toBe(
      "Wed 2 Dec, 13:00",
    );
  });
});

describe("describeDay", () => {
  test("Today, Tomorrow, then the full date", () => {
    expect(describeDay("2026-11-30", "2026-11-30")).toEqual({
      label: "Today",
      fullLabel: "Monday 30 November",
    });
    expect(describeDay("2026-12-01", "2026-11-30").label).toBe("Tomorrow");
    expect(describeDay("2026-12-02", "2026-11-30").label).toBe(
      "Wednesday 2 December",
    );
  });
});

describe("sharedNote", () => {
  const n = (notes: string | null) => ({ notes });
  test("returns the note when every showtime has the same one", () => {
    expect(
      sharedNote([
        n("Korean with English subtitles"),
        n("Korean with English subtitles"),
      ]),
    ).toBe("Korean with English subtitles");
  });
  test("returns null when notes differ, some are missing, or there are none", () => {
    expect(sharedNote([n("+ Q&A"), n(null)])).toBeNull();
    expect(sharedNote([n(null), n("+ Q&A")])).toBeNull();
    expect(sharedNote([n("A"), n("B")])).toBeNull();
    expect(sharedNote([])).toBeNull();
  });
});

describe("showtimeBadges", () => {
  const base: Showtime = {
    id: 1,
    startsAt: new Date(),
    bookingUrl: null,
    soldOut: false,
    formats: [],
    subtitled: false,
    audioDescribed: false,
    hardOfHearing: false,
    relaxed: false,
    babyFriendly: false,
    notes: null,
  };

  test("no badges for a standard screening", () => {
    expect(showtimeBadges(base)).toEqual([]);
  });

  test("formats first, then accessibility flags that are true", () => {
    const badges = showtimeBadges({
      ...base,
      formats: ["imax"],
      subtitled: true,
      audioDescribed: true,
    });
    expect(badges.map((b) => b.short)).toEqual(["IMAX", "SUB", "AD"]);
    expect(badges.map((b) => b.kind)).toEqual(["format", "access", "access"]);
    expect(badges[2].label).toBe("Audio described");
  });
});

describe("badgeExpansion", () => {
  test.each([
    ["IMAX", "IMAX", ""],
    ["Relaxed", "Relaxed screening", " screening"],
    ["SUB", "Subtitled", " (Subtitled)"], // a prefix of letters, not a word
    ["AD", "Audio described", " (Audio described)"],
    ["Baby", "Parent and baby screening", " (Parent and baby screening)"],
  ])("%s / %s → %j", (short, label, expected) => {
    expect(badgeExpansion({ short, label })).toBe(expected);
  });
});
