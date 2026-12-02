import { describe, expect, test } from "vitest";
import { first, parseDate, parseSearch } from "./whats-on-filters";

const TODAY = "2026-11-30";

describe("parseDate", () => {
  test("a valid date within the range is kept", () => {
    expect(parseDate("2026-12-01", TODAY)).toBe("2026-12-01");
  });

  test.each([
    ["missing", undefined],
    ["not a date", "tomorrow"],
    ["impossible date", "2026-02-30"],
    ["in the past", "2026-11-29"],
    ["too far ahead (beyond 14 days)", "2026-12-14"],
  ])("falls back to today: %s", (_, date) => {
    expect(parseDate(date, TODAY)).toBe(TODAY);
  });

  test("the last selectable day (today + 13) is allowed", () => {
    expect(parseDate("2026-12-13", TODAY)).toBe("2026-12-13");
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
