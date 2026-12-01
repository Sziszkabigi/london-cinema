import { describe, expect, test } from "vitest";
import {
  isCompleteSync,
  mayDeleteScreenings,
  planRun,
  runStatus,
  venueStatePatch,
  type VenueOutcome,
  type VenueSyncState,
} from "./sync-plan";

const TAG = "20261201.060000";
const NEXT_TAG = "20261201.120000";
const now = new Date("2026-12-01T12:30:00Z");

/** Eight configured venues, a..h, none processed yet. */
const fresh = (): VenueSyncState[] =>
  "abcdefgh".split("").map((c) => ({
    slug: `venue-${c}`,
    sourceRef: `src-${c}`,
    lastProcessedRelease: null,
  }));

const indexWithout = (...missing: string[]) =>
  new Set(
    fresh()
      .map((v) => v.sourceRef)
      .filter((id) => !missing.includes(id)),
  );

const slugs = (venues: VenueSyncState[]) => venues.map((v) => v.slug);

/** Applies an outcome the way the loader will, returning the new state. */
function apply(
  venue: VenueSyncState,
  outcome: VenueOutcome,
  tag = TAG,
): VenueSyncState {
  const patch = venueStatePatch(outcome, tag, now);
  return {
    ...venue,
    lastProcessedRelease:
      patch.lastProcessedRelease ?? venue.lastProcessedRelease,
  };
}

const complete: VenueOutcome = {
  kind: "processed",
  accepted: 120,
  rejected: 0,
  deletionGuardPassed: true,
};

describe("planRun: missing venues", () => {
  test("a venue missing from the index is a warning, not processed", () => {
    const plan = planRun({
      releaseTag: TAG,
      mode: "normal",
      venues: fresh(),
      indexIds: indexWithout("src-b"),
    });
    expect(plan.kind).toBe("run");
    if (plan.kind !== "run") return;
    expect(slugs(plan.missing)).toEqual(["venue-b"]);
    expect(slugs(plan.toProcess)).not.toContain("venue-b");
    expect(plan.upToDate).toBe(false);
  });

  test("a missing venue stays eligible on the next run of the same release", () => {
    // Run 1: everything else processed completely; venue-b missing.
    let venues = fresh().map((v) =>
      v.slug === "venue-b" ? apply(v, { kind: "missing" }) : apply(v, complete),
    );
    // Run 2, same release tag: venue-b is checked again, nothing re-downloaded.
    const plan = planRun({
      releaseTag: TAG,
      mode: "normal",
      venues,
      indexIds: indexWithout("src-b"),
    });
    if (plan.kind !== "run") throw new Error("expected a run");
    expect(slugs(plan.missing)).toEqual(["venue-b"]);
    expect(plan.toProcess).toEqual([]);
    expect(plan.upToDate).toBe(false);

    // A later release that includes venue-b again: it's processed.
    venues = venues.map((v) => ({ ...v }));
    const next = planRun({
      releaseTag: NEXT_TAG,
      mode: "normal",
      venues,
      indexIds: indexWithout(),
    });
    if (next.kind !== "run") throw new Error("expected a run");
    expect(slugs(next.toProcess)).toContain("venue-b");
  });

  test("more than 25% of venues missing aborts the run before any writes", () => {
    const plan = planRun({
      releaseTag: TAG,
      mode: "normal",
      venues: fresh(),
      indexIds: indexWithout("src-a", "src-b", "src-c"), // 3 of 8 = 37.5%
    });
    expect(plan.kind).toBe("abort");
  });

  test("exactly 25% missing still runs (threshold is 'more than')", () => {
    const plan = planRun({
      releaseTag: TAG,
      mode: "normal",
      venues: fresh(),
      indexIds: indexWithout("src-a", "src-b"), // 2 of 8
    });
    expect(plan.kind).toBe("run");
  });

  test("missing venues don't affect the run status", () => {
    expect(runStatus([{ kind: "missing" }, complete, complete])).toBe(
      "succeeded",
    );
  });
});

describe("planRun: retries within a release", () => {
  test("a succeeded normal run doesn't stop retrying its failed venues", () => {
    // Run 1 on TAG: venue-c's download fails; everything else completes.
    const outcomes = new Map<string, VenueOutcome>(
      fresh().map((v) => [
        v.slug,
        v.slug === "venue-c" ? { kind: "failed", error: "timeout" } : complete,
      ]),
    );
    expect(runStatus([...outcomes.values()])).toBe("partial");
    const venues = fresh().map((v) => apply(v, outcomes.get(v.slug)!));

    // Run 2 on the same TAG retries only venue-c.
    const plan = planRun({
      releaseTag: TAG,
      mode: "normal",
      venues,
      indexIds: indexWithout(),
    });
    if (plan.kind !== "run") throw new Error("expected a run");
    expect(slugs(plan.toProcess)).toEqual(["venue-c"]);

    // Run 2 completes venue-c; run 3 on the same TAG has nothing to do.
    const after = venues.map((v) =>
      v.slug === "venue-c" ? apply(v, complete) : v,
    );
    const run3 = planRun({
      releaseTag: TAG,
      mode: "normal",
      venues: after,
      indexIds: indexWithout(),
    });
    expect(run3).toEqual({
      kind: "run",
      toProcess: [],
      missing: [],
      upToDate: true,
    });
  });

  test("an incomplete but processed file isn't re-downloaded for the same release", () => {
    const venue = apply(fresh()[0], {
      kind: "processed",
      accepted: 40,
      rejected: 2,
      deletionGuardPassed: true,
    });
    expect(venue.lastProcessedRelease).toBe(TAG);
    const plan = planRun({
      releaseTag: TAG,
      mode: "normal",
      venues: [venue],
      indexIds: new Set(["src-a"]),
    });
    if (plan.kind !== "run") throw new Error("expected a run");
    expect(plan.toProcess).toEqual([]);
  });

  test("a new release makes every present venue eligible again", () => {
    const venues = fresh().map((v) => apply(v, complete));
    const plan = planRun({
      releaseTag: NEXT_TAG,
      mode: "normal",
      venues,
      indexIds: indexWithout(),
    });
    if (plan.kind !== "run") throw new Error("expected a run");
    expect(plan.toProcess).toHaveLength(8);
  });
});

describe("planRun: --force and --venue", () => {
  const allProcessed = () => fresh().map((v) => apply(v, complete));

  test("forced reprocesses venues already processed for this release", () => {
    const plan = planRun({
      releaseTag: TAG,
      mode: "forced",
      venues: allProcessed(),
      indexIds: indexWithout("src-h"),
    });
    if (plan.kind !== "run") throw new Error("expected a run");
    expect(plan.toProcess).toHaveLength(7);
    expect(slugs(plan.missing)).toEqual(["venue-h"]);
  });

  test("targeted processes only that venue, even if already processed", () => {
    const plan = planRun({
      releaseTag: TAG,
      mode: "targeted",
      targetSlug: "venue-d",
      venues: allProcessed(),
      indexIds: indexWithout(),
    });
    if (plan.kind !== "run") throw new Error("expected a run");
    expect(slugs(plan.toProcess)).toEqual(["venue-d"]);
  });

  test("targeted at a missing venue reports it missing (no abort)", () => {
    const plan = planRun({
      releaseTag: TAG,
      mode: "targeted",
      targetSlug: "venue-d",
      venues: fresh(),
      indexIds: indexWithout("src-d"),
    });
    expect(plan).toMatchObject({ kind: "run", toProcess: [], upToDate: false });
  });

  test("targeted at an unknown venue aborts", () => {
    const plan = planRun({
      releaseTag: TAG,
      mode: "targeted",
      targetSlug: "nowhere",
      venues: fresh(),
      indexIds: indexWithout(),
    });
    expect(plan.kind).toBe("abort");
  });
});

describe("venueStatePatch: three levels of sync", () => {
  test("missing: attempted only", () => {
    const patch = venueStatePatch({ kind: "missing" }, TAG, now);
    expect(patch).toEqual({
      lastAttemptedAt: now,
      lastError: "Missing from source index",
    });
  });

  test("failed (truncated, invalid JSON, network): attempted only", () => {
    const patch = venueStatePatch(
      { kind: "failed", error: "Unexpected end of JSON input" },
      TAG,
      now,
    );
    expect(patch.lastProcessedRelease).toBeUndefined();
    expect(patch.lastCompleteSyncAt).toBeUndefined();
  });

  test.each<[string, VenueOutcome]>([
    [
      "empty file",
      {
        kind: "processed",
        accepted: 0,
        rejected: 0,
        deletionGuardPassed: false,
      },
    ],
    [
      "failed validation",
      {
        kind: "processed",
        accepted: 80,
        rejected: 3,
        deletionGuardPassed: true,
      },
    ],
    [
      "deletion guard tripped",
      {
        kind: "processed",
        accepted: 20,
        rejected: 0,
        deletionGuardPassed: false,
      },
    ],
  ])("%s: processed, but freshness is not refreshed", (reason, outcome) => {
    const patch = venueStatePatch(outcome, TAG, now);
    expect(patch.lastProcessedRelease).toBe(TAG);
    expect(patch.lastCompleteSyncAt).toBeUndefined();
    expect(patch.lastCompleteRelease).toBeUndefined();
    expect(patch.lastError).toContain(reason);
    expect(isCompleteSync(outcome)).toBe(false);
    expect(mayDeleteScreenings(outcome)).toBe(false);
  });

  test("an empty file is reported as just that", () => {
    const patch = venueStatePatch(
      {
        kind: "processed",
        accepted: 0,
        rejected: 0,
        deletionGuardPassed: false,
      },
      TAG,
      now,
    );
    expect(patch.lastError).toBe("Incomplete: empty file");
  });

  test("complete: refreshes freshness, allows deletions, clears the error", () => {
    const patch = venueStatePatch(complete, TAG, now);
    expect(patch).toEqual({
      lastAttemptedAt: now,
      lastProcessedRelease: TAG,
      lastProcessedAt: now,
      lastCompleteRelease: TAG,
      lastCompleteSyncAt: now,
      lastError: null,
    });
    expect(mayDeleteScreenings(complete)).toBe(true);
  });
});

describe("runStatus: the 25% failure threshold", () => {
  const failed: VenueOutcome = { kind: "failed", error: "HTTP 503" };

  test("no failures: succeeded, even with incomplete venues", () => {
    expect(
      runStatus([
        complete,
        {
          kind: "processed",
          accepted: 0,
          rejected: 0,
          deletionGuardPassed: false,
        },
      ]),
    ).toBe("succeeded");
  });

  test("up to 25% of attempted downloads failing: partial", () => {
    expect(runStatus([failed, complete, complete, complete])).toBe("partial");
  });

  test("more than 25% failing: failed", () => {
    expect(runStatus([failed, failed, complete, complete, complete])).toBe(
      "failed",
    );
  });

  test("missing venues are excluded from the denominator", () => {
    // 1 failed of 3 attempted = 33% → failed, despite 5 missing venues.
    const missing: VenueOutcome = { kind: "missing" };
    expect(
      runStatus([
        failed,
        complete,
        complete,
        missing,
        missing,
        missing,
        missing,
        missing,
      ]),
    ).toBe("failed");
  });
});
