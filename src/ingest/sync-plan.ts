/**
 * Pure rules for one ingest run (ADR 0003, decisions 7 and 8): which venues
 * to process, what each venue's outcome means for its stored sync state,
 * whether deletions are allowed, and the run's final status.
 *
 * No I/O here: the loader (Step 4d) reads `venue_sources`, calls these
 * functions and writes the results.
 */

export type RunMode = "normal" | "forced" | "targeted";
export type RunStatus = "succeeded" | "partial" | "failed";

/** A configured venue and its stored sync state for this source. */
export interface VenueSyncState {
  slug: string;
  /** The source's id for the venue, e.g. "odeon.co.uk-greenwich". */
  sourceRef: string;
  lastProcessedRelease: string | null;
}

export interface PlanInput {
  releaseTag: string;
  mode: RunMode;
  /** Required for `targeted` runs (`--venue <slug>`). */
  targetSlug?: string;
  /** Configured venues whose authoritative listings source is this source. */
  venues: readonly VenueSyncState[];
  /** Venue ids present in the source's index for this release. */
  indexIds: ReadonlySet<string>;
}

export type RunPlan =
  | { kind: "abort"; reason: string }
  | {
      kind: "run";
      /** Present in the index and to be downloaded and processed. */
      toProcess: VenueSyncState[];
      /** Configured but missing from the index: a warning, retried next run. */
      missing: VenueSyncState[];
      /** Nothing to download and nothing missing: the run ends at once. */
      upToDate: boolean;
    };

/**
 * More than this share of venues failing points to a systemic problem:
 * - downloads/parsing: the run is `failed` (instead of `partial`);
 * - missing from the index: the index is probably broken, so the run aborts
 *   before writing anything.
 */
export const MAX_FAILURE_SHARE = 0.25;

export function planRun(input: PlanInput): RunPlan {
  const { releaseTag, mode, venues, indexIds } = input;

  let selected: readonly VenueSyncState[] = venues;
  if (mode === "targeted") {
    const target = venues.find((v) => v.slug === input.targetSlug);
    if (!target) {
      return {
        kind: "abort",
        reason: `Unknown venue "${input.targetSlug ?? ""}" (not configured for this source)`,
      };
    }
    selected = [target];
  }

  const missing = selected.filter((v) => !indexIds.has(v.sourceRef));
  const present = selected.filter((v) => indexIds.has(v.sourceRef));

  // Only meaningful across the whole configuration: one targeted venue
  // missing is just that venue missing.
  if (mode !== "targeted" && venues.length > 0) {
    const share = missing.length / venues.length;
    if (share > MAX_FAILURE_SHARE) {
      return {
        kind: "abort",
        reason: `${missing.length} of ${venues.length} configured venues are missing from the index: it looks broken, so nothing was written`,
      };
    }
  }

  // Normal runs skip venues already processed for this release, and retry
  // everything else. Whether an earlier run for this release succeeded is
  // irrelevant: retry eligibility is per venue, never per release.
  const toProcess =
    mode === "normal"
      ? present.filter((v) => v.lastProcessedRelease !== releaseTag)
      : present;

  return {
    kind: "run",
    toProcess,
    missing,
    upToDate: toProcess.length === 0 && missing.length === 0,
  };
}

/** What happened to one venue in a run. */
export type VenueOutcome =
  | { kind: "missing" }
  /** Download failed, was truncated, or wasn't valid JSON: nothing written. */
  | { kind: "failed"; error: string }
  | {
      kind: "processed";
      /** Screenings that passed validation (and were upserted). */
      accepted: number;
      /** Showings or performances that failed validation. */
      rejected: number;
      /** ADR 0002's guard: incoming is at least 50% of stored future screenings. */
      deletionGuardPassed: boolean;
    };

/**
 * A complete, trustworthy sync: our stored listings can be made to match the
 * source exactly. Only then are deletions allowed and freshness refreshed.
 */
export function isCompleteSync(outcome: VenueOutcome): boolean {
  return (
    outcome.kind === "processed" &&
    outcome.accepted > 0 &&
    outcome.rejected === 0 &&
    outcome.deletionGuardPassed
  );
}

/** Deletions for a venue happen only on a complete sync (ADR 0003, decision 8). */
export const mayDeleteScreenings = isCompleteSync;

/** Changes to a venue's `venue_sources` sync state after an outcome. */
export interface VenueStatePatch {
  lastAttemptedAt: Date;
  lastProcessedRelease?: string;
  lastProcessedAt?: Date;
  lastCompleteRelease?: string;
  lastCompleteSyncAt?: Date;
  lastError: string | null;
}

export function venueStatePatch(
  outcome: VenueOutcome,
  releaseTag: string,
  now: Date,
): VenueStatePatch {
  switch (outcome.kind) {
    case "missing":
      return { lastAttemptedAt: now, lastError: "Missing from source index" };
    case "failed":
      return { lastAttemptedAt: now, lastError: outcome.error };
    case "processed": {
      const processed = {
        lastAttemptedAt: now,
        lastProcessedRelease: releaseTag,
        lastProcessedAt: now,
      };
      if (isCompleteSync(outcome)) {
        return {
          ...processed,
          lastCompleteRelease: releaseTag,
          lastCompleteSyncAt: now,
          lastError: null,
        };
      }
      return { ...processed, lastError: incompleteReason(outcome) };
    }
  }
}

function incompleteReason(
  outcome: Extract<VenueOutcome, { kind: "processed" }>,
): string {
  const reasons: string[] = [];
  if (outcome.accepted === 0 && outcome.rejected === 0) {
    reasons.push("empty file");
  }
  if (outcome.rejected > 0) {
    reasons.push(`${outcome.rejected} record(s) failed validation`);
  }
  // With nothing incoming the guard can't pass; saying so would add noise.
  const empty = outcome.accepted === 0 && outcome.rejected === 0;
  if (!outcome.deletionGuardPassed && !empty) {
    reasons.push("deletion guard tripped");
  }
  return `Incomplete: ${reasons.join("; ")}`;
}

/**
 * The run's status. Missing venues are warnings and don't affect it (a
 * broken index aborts in `planRun` instead). Failed downloads count against
 * the venues the run actually tried to download.
 */
export function runStatus(outcomes: readonly VenueOutcome[]): RunStatus {
  const attempted = outcomes.filter((o) => o.kind !== "missing").length;
  const failed = outcomes.filter((o) => o.kind === "failed").length;
  if (failed === 0) return "succeeded";
  return failed / attempted > MAX_FAILURE_SHARE ? "failed" : "partial";
}
