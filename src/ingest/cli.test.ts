import { describe, expect, test } from "vitest";
import { parseArgs } from "./cli";

describe("pnpm ingest arguments", () => {
  test("defaults and flags", () => {
    expect(parseArgs([])).toEqual({
      dryRun: false,
      force: false,
      simulateSeedClear: false,
      noCache: false,
      noCleanup: false,
      acceptShrink: false,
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

  test("--accept-shrink: preview, then apply what was reviewed", () => {
    expect(
      parseArgs(["--venue", "v", "--accept-shrink", "--dry-run"]),
    ).toMatchObject({
      acceptShrink: true,
      dryRun: true,
    });
    expect(
      parseArgs([
        "--venue",
        "v",
        "--accept-shrink",
        "--release",
        "20261201.073517",
        "--expect-deletions",
        "12",
      ]),
    ).toMatchObject({ release: "20261201.073517", expectDeletions: 12 });
  });

  test.each([
    [["--venue"], /--venue needs a value/],
    [["--venue", "--force"], /--venue needs a value/],
    [["--accept-shrink", "--dry-run"], /needs --venue/],
    [["--venue", "v", "--accept-shrink"], /from a dry run/],
    [
      ["--venue", "v", "--accept-shrink", "--release", "20261201.073517"],
      /from a dry run/,
    ],
    [
      ["--venue", "v", "--accept-shrink", "--expect-deletions", "3"],
      /from a dry run/,
    ],
    [
      [
        "--venue",
        "v",
        "--accept-shrink",
        "--release",
        "latest",
        "--expect-deletions",
        "3",
      ],
      /release tag/,
    ],
    [
      [
        "--venue",
        "v",
        "--accept-shrink",
        "--release",
        "20261201.073517",
        "--expect-deletions",
        "-1",
      ],
      /needs a value|whole number/,
    ],
    [
      [
        "--venue",
        "v",
        "--accept-shrink",
        "--release",
        "20261201.073517",
        "--expect-deletions",
        "two",
      ],
      /whole number/,
    ],
    [["--release", "20261201.073517"], /only work with --accept-shrink/],
    [["--force", "--venue", "x"], /either --force or --venue/],
    [["--simulate-seed-clear"], /only works with --dry-run/],
    [["--delete-everything"], /Unknown option/],
  ])("%j is rejected", (argv, message) => {
    expect(() => parseArgs(argv)).toThrow(message);
  });
});
