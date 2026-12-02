import { describe, expect, test } from "vitest";
import { first, parseDate, parseSearch } from "./whats-on-filters";

const TODAY = "2026-11-30";

describe("parseDate", () => {
  const range = { first: TODAY, last: "2027-12-08" };

  test("a valid date within the range is kept", () => {
    expect(parseDate("2026-12-01", TODAY, range)).toBe("2026-12-01");
    expect(parseDate("2027-06-15", TODAY, range)).toBe("2027-06-15");
  });

  test.each([
    ["missing", undefined],
    ["not a date", "tomorrow"],
    ["impossible date", "2026-02-30"],
    ["in the past", "2026-11-29"],
    ["beyond the last date with screenings", "2027-12-09"],
  ])("falls back to today: %s", (_, date) => {
    expect(parseDate(date, TODAY, range)).toBe(TODAY);
  });

  test("the first and last dates of the range are allowed", () => {
    expect(parseDate(TODAY, TODAY, range)).toBe(TODAY);
    expect(parseDate("2027-12-08", TODAY, range)).toBe("2027-12-08");
  });

  test("without a range: the seven-day browsing window", () => {
    expect(parseDate("2026-12-06", TODAY)).toBe("2026-12-06"); // today + 6
    expect(parseDate("2026-12-07", TODAY)).toBe(TODAY); // today + 7
    expect(parseDate("2027-12-08", TODAY)).toBe(TODAY);
  });
});

describe("parseSearch", () => {
  test("trimmed, whitespace collapsed, length capped", () => {
    expect(parseSearch("  the   godfather ")).toBe("the godfather");
    expect(parseSearch("   ")).toBeUndefined();
    expect(parseSearch(undefined)).toBeUndefined();
    expect(parseSearch("x".repeat(500))).toHaveLength(100);
  });
});

test("first: repeated parameters use the first value", () => {
  expect(first(["35mm", "imax"])).toBe("35mm");
  expect(first("imax")).toBe("imax");
  expect(first(undefined)).toBeUndefined();
});
