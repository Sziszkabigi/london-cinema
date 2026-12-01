/**
 * One ingest run from Clusterflick (ADR 0003). The CLI (`pnpm ingest`,
 * Step 4e) wraps this; tests call it directly with a fake client and the
 * test database.
 *
 * Order of work:
 * 1. Take the advisory lock (or stop: another ingest is running).
 * 2. Refuse if any seed data exists (seed and real data never mix).
 * 3. Record the run; read latest.json and index.json (licence checked).
 *    Stop without writes if the index's release differs from latest's.
 * 4. Plan: which venues to process or retry (`planRun`); abort if more
 *    than 25% of venues are missing (broken index).
 * 5. Download (4 at a time), validate and transform each venue.
 * 6. Plan and apply film identities across all processed venues.
 * 7. Sync each venue in its own transaction; record its sync state.
 * 8. Finish the run: status and stats.
 */
import { eq, gte, inArray, and } from "drizzle-orm";
import type { VenueConfig } from "@/config/venue-config";
import { ingestRuns, screenings, venueSources, venues } from "@/db/schema";
import {
  collectFilmCandidates,
  identityWarnings,
  planFilms,
} from "./film-identity";
import {
  countSeedRows,
  type Db,
  type Executor,
  withIngestLock,
} from "./guards";
import {
  applyFilmPlan,
  syncVenueScreenings,
  upsertVenue,
  writeVenueState,
} from "./load";
import { cachedVenueFiles } from "./cache";
import { cleanup } from "./cleanup";
import type { ClusterflickClient } from "./sources/clusterflick/client";
import {
  type IndexVenue,
  parseIndexVenue,
  parseVenueFile,
} from "./sources/clusterflick/schema";
import {
  type IncomingScreening,
  SOURCE,
  type TransformStats,
  transformVenueFile,
} from "./sources/clusterflick/transform";
import {
  planRun,
  type RunMode,
  runStatus,
  type VenueOutcome,
  venueStatePatch,
} from "./sync-plan";

export type IngestOptions = {
  /** The database, or a transaction (dry runs roll everything back). */
  db: Executor;
  client: Pick<
    ClusterflickClient,
    "getLatestReleaseTag" | "getIndex" | "getVenueFile"
  >;
  venues: readonly VenueConfig[];
  mode?: RunMode;
  /** For `targeted` runs: our venue slug. */
  targetSlug?: string;
  /** Injected in tests; defaults to the real clock. */
  now?: () => Date;
  concurrency?: number;
  /** Cache venue files per release here (`.cache/ingest`); off when omitted. */
  cacheDir?: string;
  /**
   * A reviewed shrink override (ADR 0003, decision 14), only for a targeted
   * run. `release` and `expectDeletions` are what the person reviewed in a
   * dry run; both null while previewing.
   */
  acceptShrink?: { release: string | null; expectDeletions: number | null };
  /**
   * Clean up old screenings and long-unseen films after a succeeded or
   * partial run (ADR 0003, decision 13). On unless set to false.
   */
  cleanup?: boolean;
  log?: (message: string) => void;
};

export type IngestResult =
  | { kind: "locked" }
  | { kind: "refused"; reason: string }
  | {
      kind: "finished";
      runId: number;
      status: "succeeded" | "partial" | "failed";
      releaseTag: string | null;
      upToDate: boolean;
      stats: RunStats;
      error?: string;
    };

export type RunStats = {
  cleanup?: { screenings: number; films: number; skipped?: string };
  acceptedShrink?: {
    venue: string;
    release: string;
    stored: number;
    incoming: number;
    deleted: number;
  };
  venues: number;
  completeVenues: number;
  films: number;
  screenings: number;
  deleted: number;
  missingVenues: string[];
  failedVenues: string[];
  warnings: string[];
};

type Downloaded = {
  config: VenueConfig;
  sourceRef: string;
  indexVenue: IndexVenue;
  screenings: IncomingScreening[];
  rejected: number;
  transform: TransformStats;
};

/** A run holding the advisory lock (one ingest at a time). */
export async function runIngest(
  options: IngestOptions & { db: Db },
): Promise<IngestResult> {
  const locked = await withIngestLock(options.db, () =>
    runIngestUnlocked(options),
  );
  return locked.acquired ? locked.value : { kind: "locked" };
}

/**
 * The run itself, for a caller that already holds the lock, e.g. a dry run
 * that executes everything inside one transaction and rolls it back.
 */
export async function runIngestUnlocked(
  options: IngestOptions,
): Promise<IngestResult> {
  const {
    db,
    client,
    mode = "normal",
    targetSlug,
    now: clock = () => new Date(),
    concurrency = 4,
    cacheDir,
    cleanup: runCleanup = true,
    log = () => {},
  } = options;
  const configured = options.venues.filter(
    (v) => v.listingsSource === SOURCE && v.sources[SOURCE],
  );

  const seedRows = await countSeedRows(db);
  if (seedRows > 0) {
    return {
      kind: "refused",
      reason: `${seedRows} seed rows exist: run \`pnpm db:seed:clear\` first (seed and real data never mix)`,
    };
  }

  const runStartedAt = clock();
  const [run] = await db
    .insert(ingestRuns)
    .values({
      source: SOURCE,
      mode,
      status: "running",
      startedAt: runStartedAt,
    })
    .returning({ id: ingestRuns.id });
  const stats: RunStats = {
    venues: 0,
    completeVenues: 0,
    films: 0,
    screenings: 0,
    deleted: 0,
    missingVenues: [],
    failedVenues: [],
    warnings: [],
  };
  let releaseTag: string | null = null;

  const finish = async (
    status: "succeeded" | "partial" | "failed",
    extra: { upToDate?: boolean; error?: string } = {},
  ): Promise<IngestResult> => {
    await db
      .update(ingestRuns)
      .set({
        status,
        releaseTag,
        finishedAt: clock(),
        stats,
        error: extra.error ?? null,
      })
      .where(eq(ingestRuns.id, run.id));
    log(`Run ${run.id}: ${status}${extra.error ? ` (${extra.error})` : ""}`);
    return {
      kind: "finished",
      runId: run.id,
      status,
      releaseTag,
      upToDate: extra.upToDate ?? false,
      stats,
      ...(extra.error ? { error: extra.error } : {}),
    };
  };

  try {
    // --- 3. Release and index ------------------------------------------------
    releaseTag = await client.getLatestReleaseTag();
    const index = await client.getIndex(); // throws if the licence changed
    const files = cacheDir
      ? cachedVenueFiles(client.getVenueFile, { dir: cacheDir, releaseTag })
      : { getVenueFile: client.getVenueFile, hits: () => 0 };
    if (index.releases.data.tag !== releaseTag) {
      return finish("failed", {
        error: `A new release appeared during the run (${releaseTag} → ${index.releases.data.tag}); nothing written, the next run picks it up`,
      });
    }
    stats.warnings.push(...unconfiguredChainVenues(configured, index.venues));

    // --- 4. Plan ---------------------------------------------------------------
    const state = await readVenueState(db, configured);

    // --accept-shrink: tied to one venue and the release that was reviewed.
    const { acceptShrink } = options;
    if (acceptShrink) {
      const target = targetSlug ? state.get(targetSlug) : undefined;
      if (mode !== "targeted" || !targetSlug) {
        return finish("failed", { error: "--accept-shrink needs --venue" });
      }
      if (
        acceptShrink.release !== null &&
        acceptShrink.release !== releaseTag
      ) {
        return finish("failed", {
          error: `--accept-shrink was reviewed for release ${acceptShrink.release}, but the current release is ${releaseTag}: nothing written. Review again with --dry-run.`,
        });
      }
      if (
        !target ||
        target.lastProcessedRelease !== releaseTag ||
        !target.lastError?.includes("deletion guard tripped")
      ) {
        return finish("failed", {
          error: `--accept-shrink: the deletion guard didn't trip for ${targetSlug} in release ${releaseTag}, so there is nothing to accept.`,
        });
      }
    }
    const plan = planRun({
      releaseTag,
      mode,
      targetSlug,
      indexIds: new Set(Object.keys(index.venues)),
      venues: configured.map((v) => ({
        slug: v.slug,
        sourceRef: v.sources[SOURCE]!,
        lastProcessedRelease: state.get(v.slug)?.lastProcessedRelease ?? null,
      })),
    });
    if (plan.kind === "abort") return finish("failed", { error: plan.reason });

    const outcomes: VenueOutcome[] = [];
    for (const missing of plan.missing) {
      stats.missingVenues.push(missing.slug);
      outcomes.push({ kind: "missing" });
      const known = state.get(missing.slug);
      if (known) {
        await writeVenueState(
          db,
          known.venueSourceId,
          venueStatePatch({ kind: "missing" }, releaseTag, clock()),
        );
      }
    }
    if (plan.upToDate) return finish("succeeded", { upToDate: true });

    // --- 5. Download, validate, transform ---------------------------------------
    const bySlug = new Map(configured.map((v) => [v.slug, v]));
    const downloaded: Downloaded[] = [];
    const now = clock();
    await forEachLimited(plan.toProcess, concurrency, async (venue) => {
      const config = bySlug.get(venue.slug)!;
      const failed = async (error: string) => {
        stats.failedVenues.push(venue.slug);
        outcomes.push({ kind: "failed", error });
        const known = state.get(venue.slug);
        if (known) {
          await writeVenueState(
            db,
            known.venueSourceId,
            venueStatePatch({ kind: "failed", error }, releaseTag!, clock()),
          );
        }
      };
      const entry = parseIndexVenue(index, venue.sourceRef);
      if (entry.kind !== "venue") {
        return failed(
          `Index entry ${entry.kind}${entry.kind === "invalid" ? `: ${entry.reason}` : ""}`,
        );
      }
      let json: unknown;
      try {
        json = await files.getVenueFile(entry.venue.data);
      } catch (error) {
        return failed(error instanceof Error ? error.message : String(error));
      }
      const parsed = parseVenueFile(json);
      if (!parsed.ok) return failed(parsed.error);
      const { screenings: incoming, stats: t } = transformVenueFile({
        venueSourceId: venue.sourceRef,
        file: parsed.file,
        now,
      });
      if (parsed.file.rejections.length > 0) {
        stats.warnings.push(
          `${venue.slug}: ${parsed.file.rejections.length} record(s) failed validation, e.g. ${parsed.file.rejections[0].reason}`,
        );
      }
      downloaded.push({
        config,
        sourceRef: venue.sourceRef,
        indexVenue: entry.venue,
        screenings: incoming,
        rejected: parsed.file.rejections.length,
        transform: t,
      });
    });
    downloaded.sort((a, b) => (a.config.slug < b.config.slug ? -1 : 1));

    // --- 6. Films ---------------------------------------------------------------
    const all = downloaded.flatMap((d) => d.screenings);
    const candidates = collectFilmCandidates(all);
    const existing = await db.query.films.findMany({
      columns: { id: true, identityKey: true, kind: true, slug: true },
    });
    const stored = await db
      .select({ sourceRef: screenings.sourceRef, filmId: screenings.filmId })
      .from(screenings)
      .where(and(eq(screenings.source, SOURCE), gte(screenings.startsAt, now)));
    const filmPlan = planFilms({
      candidates,
      existing,
      filmIdBySourceRef: new Map(stored.map((r) => [r.sourceRef, r.filmId])),
      processedVenues: new Set(downloaded.map((d) => d.sourceRef)),
    });
    const filmIds = await applyFilmPlan(
      db,
      filmPlan,
      candidates.map((c) => c.identityKey),
      runStartedAt,
    );
    stats.films = candidates.length;
    stats.warnings.push(...identityWarnings(candidates));

    // --- 7. Venues ----------------------------------------------------------------
    for (const d of downloaded) {
      try {
        const { venueId, venueSourceId } = await upsertVenue(db, {
          config: d.config,
          indexVenue: d.indexVenue,
          source: SOURCE,
          sourceRef: d.sourceRef,
        });
        const result = await syncVenueScreenings(db, {
          venueId,
          venueSourceId,
          source: SOURCE,
          incoming: d.screenings,
          rejected: d.rejected,
          filmIds,
          releaseTag,
          runStartedAt,
          now,
          statePatch: venueStatePatch,
          ...(acceptShrink && d.config.slug === targetSlug
            ? {
                acceptShrink: { expectDeletions: acceptShrink.expectDeletions },
              }
            : {}),
        });
        if (acceptShrink && d.config.slug === targetSlug) {
          stats.acceptedShrink = {
            venue: d.config.slug,
            release: releaseTag,
            stored: result.stored,
            incoming: result.upserted,
            deleted: result.deleted,
          };
        }
        outcomes.push(result.outcome);
        stats.venues += 1;
        stats.screenings += result.upserted;
        stats.deleted += result.deleted;
        const patch = venueStatePatch(result.outcome, releaseTag, now);
        if (patch.lastCompleteSyncAt) stats.completeVenues += 1;
        else stats.warnings.push(`${d.config.slug}: ${patch.lastError}`);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        stats.failedVenues.push(d.config.slug);
        outcomes.push({ kind: "failed", error: message });
      }
    }

    if (files.hits() > 0)
      log(`Served ${files.hits()} venue file(s) from the cache`);
    const status = runStatus(outcomes);

    // Cleanup: only after a run that didn't fail, inside the same lock.
    if (runCleanup && status !== "failed") {
      try {
        const report = await cleanup(db, { now: clock(), apply: true });
        stats.cleanup = {
          screenings: report.screenings,
          films: report.films,
          ...(report.skipped ? { skipped: report.skipped } : {}),
        };
        if (report.skipped) {
          stats.warnings.push(`Cleanup skipped: ${report.skipped}`);
        }
      } catch (error) {
        stats.warnings.push(
          `Cleanup failed, nothing deleted: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    return finish(status);
  } catch (error) {
    // Release/index problems (network, format, licence) and unexpected
    // errors: the run fails. Venues already synced keep their writes.
    return finish("failed", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/** Configured venues' stored sync state, by our slug. */
async function readVenueState(
  db: Executor,
  configured: readonly VenueConfig[],
): Promise<
  Map<
    string,
    {
      venueSourceId: number;
      lastProcessedRelease: string | null;
      lastError: string | null;
    }
  >
> {
  if (configured.length === 0) return new Map();
  const rows = await db
    .select({
      slug: venues.slug,
      venueSourceId: venueSources.id,
      lastProcessedRelease: venueSources.lastProcessedRelease,
      lastError: venueSources.lastError,
    })
    .from(venueSources)
    .innerJoin(venues, eq(venues.id, venueSources.venueId))
    .where(
      and(
        eq(venueSources.source, SOURCE),
        inArray(
          venues.slug,
          configured.map((v) => v.slug),
        ),
      ),
    );
  return new Map(rows.map((r) => [r.slug, r]));
}

/**
 * Chain venues in the index that we don't configure: reported, never added
 * (ADR 0003, decision 2).
 */
function unconfiguredChainVenues(
  configured: readonly VenueConfig[],
  indexVenues: Record<string, unknown>,
): string[] {
  const ids = new Set(configured.map((v) => v.sources[SOURCE]));
  const prefixes = new Set(
    configured
      .filter((v) => v.chain)
      .map((v) => v.sources[SOURCE]!.split("-")[0] + "-"),
  );
  return Object.keys(indexVenues)
    .filter((id) => !ids.has(id) && [...prefixes].some((p) => id.startsWith(p)))
    .sort()
    .map((id) => `Chain venue in the index but not configured: ${id}`);
}

async function forEachLimited<T>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  const queue = [...items];
  const worker = async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
      await fn(item);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
}
