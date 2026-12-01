import { describe, expect, test } from "vitest";
import { parseArgs } from "./cli";

describe("pnpm ingest arguments", () => {
  test("defaults and flags", () => {
    expect(parseArgs([])).toEqual({
      dryRun: false,
      force: false,
      simulateSeedClear: false,
    });
    expect(parseArgs(["--dry-run", "--simulate-seed-clear"])).toMatchObject({
      dryRun: true,
      simulateSeedClear: true,
    });
    expect(parseArgs(["--venue", "odeon-greenwich"]).venue).toBe(
      "odeon-greenwich",
    );
    expect(parseArgs(["--force"]).force).toBe(true);
  });

  test.each([
    [["--venue"], /needs a venue slug/],
    [["--venue", "--force"], /needs a venue slug/],
    [["--force", "--venue", "x"], /either --force or --venue/],
    [["--simulate-seed-clear"], /only works with --dry-run/],
    [["--delete-everything"], /Unknown option/],
  ])("%j is rejected", (argv, message) => {
    expect(() => parseArgs(argv)).toThrow(message);
  });
});
