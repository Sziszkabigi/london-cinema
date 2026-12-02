import { describe, expect, it } from "vitest";
import {
  BROWSING_DAYS,
  browsingWindow,
  datesIn,
  isInRange,
  rangeEnd,
} from "./date-range";
import {
  dayOption,
  dayOptions,
  describeDay,
  needsYear,
  shortDate,
} from "./display";
import { londonDateOf } from "./london-time";
import { parseDate } from "./whats-on-filters";

const today = "2026-12-02";

describe("browsingWindow", () => {
  it("is today and the following six days", () => {
    expect(BROWSING_DAYS).toBe(7);
    expect(browsingWindow(today)).toEqual({
      first: "2026-12-02",
      last: "2026-12-08",
    });
    expect(datesIn(browsingWindow(today))).toEqual([
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
      "2026-12-07",
      "2026-12-08",
    ]);
  });

  it("crosses month and year ends and leap days as calendar dates", () => {
    expect(browsingWindow("2026-12-28").last).toBe("2027-01-03");
    expect(browsingWindow("2028-02-26").last).toBe("2028-03-03");
    expect(datesIn(browsingWindow("2028-02-26"))).toContain("2028-02-29");
  });

  it("spans the clock changes as seven ordinary days", () => {
    // Clocks go forward on Sun 28 March 2027 and back on Sun 31 October.
    expect(datesIn(browsingWindow("2027-03-25"))).toHaveLength(7);
    expect(browsingWindow("2027-03-25").last).toBe("2027-03-31");
    expect(browsingWindow("2027-10-28").last).toBe("2027-11-03");
  });

  it("ends at London midnight after the last day, in GMT and BST", () => {
    // GMT: London midnight is UTC midnight.
    expect(rangeEnd(browsingWindow(today)).toISOString()).toBe(
      "2026-12-09T00:00:00.000Z",
    );
    // BST: London midnight is 23:00 UTC the evening before.
    expect(rangeEnd(browsingWindow("2027-07-01")).toISOString()).toBe(
      "2027-07-07T23:00:00.000Z",
    );
    // A window ending on the night the clocks go back (31 Oct 2027).
    expect(rangeEnd(browsingWindow("2027-10-25")).toISOString()).toBe(
      "2027-11-01T00:00:00.000Z",
    );
  });

  it("isInRange: inclusive at both ends", () => {
    const window = browsingWindow(today);
    expect(isInRange(today, window)).toBe(true);
    expect(isInRange("2026-12-08", window)).toBe(true);
    expect(isInRange("2026-12-09", window)).toBe(false);
    expect(isInRange("2026-12-01", window)).toBe(false);
  });
});

describe("parseDate with the window (default)", () => {
  it("keeps today to today + 6; anything else is today", () => {
    expect(parseDate("2026-12-08", today)).toBe("2026-12-08");
    expect(parseDate("2026-12-09", today)).toBe(today);
    expect(parseDate("2027-12-08", today)).toBe(today);
    expect(parseDate("2026-12-01", today)).toBe(today);
  });
});

describe("today in London at the boundaries", () => {
  it("BST: 23:30 UTC is already the next day in London", () => {
    expect(londonDateOf(new Date("2027-07-01T22:59:59Z"))).toBe("2027-07-01");
    expect(londonDateOf(new Date("2027-07-01T23:30:00Z"))).toBe("2027-07-02");
  });

  it("GMT: midnight UTC is midnight in London", () => {
    expect(londonDateOf(new Date("2026-12-02T23:59:59Z"))).toBe("2026-12-02");
    expect(londonDateOf(new Date("2026-12-03T00:00:00Z"))).toBe("2026-12-03");
  });

  it("the clock-change nights belong to one London day each", () => {
    expect(londonDateOf(new Date("2027-03-28T00:30:00Z"))).toBe("2027-03-28");
    expect(londonDateOf(new Date("2027-03-27T23:59:00Z"))).toBe("2027-03-27");
    expect(londonDateOf(new Date("2027-10-30T23:30:00Z"))).toBe("2027-10-31");
    expect(londonDateOf(new Date("2027-10-31T00:30:00Z"))).toBe("2027-10-31");
  });
});

describe("labels", () => {
  it("the window's days, like the date pills", () => {
    expect(dayOptions(today, 3).map((d) => d.label)).toEqual([
      "Today",
      "Tomorrow",
      "Fri",
    ]);
    expect(dayOption("2026-12-08", today)).toEqual({
      date: "2026-12-08",
      label: "Tue",
      dayMonth: "8 Dec",
      fullLabel: "Tuesday 8 December",
    });
  });

  it("a window across New Year needs no years", () => {
    expect(needsYear("2027-01-03", "2026-12-28")).toBe(false);
    expect(dayOption("2027-01-03", "2026-12-28").dayMonth).toBe("3 Jan");
    expect(shortDate("2027-01-03", "2026-12-28")).toBe("Sun 3 Jan");
  });

  it("dates beyond two weeks in another year would show it (for a future calendar)", () => {
    expect(needsYear("2027-12-08", today)).toBe(true);
    expect(describeDay("2027-12-08", today).label).toBe(
      "Wednesday 8 December 2027",
    );
  });
});
