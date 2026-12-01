/**
 * `pnpm ingest`: import listings from Clusterflick (ADR 0003).
 *
 *   pnpm ingest                       normal run (new or retried venues only)
 *   pnpm ingest --force               reprocess every venue for this release
 *   pnpm ingest --venue <slug>        one venue only
 *   pnpm ingest --dry-run [...]       do everything, report, then roll back
 *   pnpm ingest --no-cache [...]      always download (skip .cache/ingest)
 *   pnpm ingest --no-cleanup [...]    skip the cleanup after the run
 *   pnpm ingest --dry-run --simulate-seed-clear
 *                                     also clear seed data first, inside the
 *                                     same rolled-back transaction
 *
 * Accepting a venue's genuine shrink (ADR 0003, decision 14), in two steps:
 *   pnpm ingest --venue <slug> --accept-shrink --dry-run
 *       → shows the release and the number of deletions, and the command:
 *   pnpm ingest --venue <slug> --accept-shrink --release <tag> --expect-deletions <n>
 *
 * A dry run downloads real data and runs every step against the real
 * database inside one transaction, then rolls it back: nothing is kept. It
 * also checks idempotency by running again (normal, then --force).
 *
 * Ingest refuses to run while database migrations are pending.
 */
import { VENUES } from "@/config/venues";
import { closeDb, getDb } from "@/db/client";
import { pendingMigrations } from "@/db/migration-status";
import { clearSeedData } from "@/db/seed/clear";
import { DEFAULT_CACHE_DIR, pruneCache } from "./cache";
import { withIngestLock } from "./guards";
import { type ListingsSummary, summariseListings } from "./report";
import {
  type IngestOptions,
  type IngestResult,
  runIngest,
  runIngestUnlocked,
} from "./run";
import { createClusterflickClient } from "./sources/clusterflick/client";

type Args = {
  dryRun: boolean;
  force: boolean;
  venue?: string;
  simulateSeedClear: boolean;
  noCache: boolean;
  noCleanup: boolean;
  acceptShrink: boolean;
  release?: string;
  expectDeletions?: number;
};

export function parseArgs(argv: readonly string[]): Args {
  const args: Args = {
    dryRun: false,
    force: false,
    simulateSeedClear: false,
    noCache: false,
    noCleanup: false,
    acceptShrink: false,
  };
  const value = (i: number, flag: string) => {
    const v = argv[i];
    if (!v || v.startsWith("--")) throw new Error(`${flag} needs a value`);
    return v;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--force") args.force = true;
    else if (arg === "--simulate-seed-clear") args.simulateSeedClear = true;
    else if (arg === "--no-cache") args.noCache = true;
    else if (arg === "--no-cleanup") args.noCleanup = true;
    else if (arg === "--accept-shrink") args.acceptShrink = true;
    else if (arg === "--venue") args.venue = value(++i, "--venue");
    else if (arg === "--release") args.release = value(++i, "--release");
    else if (arg === "--expect-deletions") {
      const raw = value(++i, "--expect-deletions");
      if (!/^\d+$/.test(raw)) {
        throw new Error("--expect-deletions needs a whole number");
      }
      args.expectDeletions = Number(raw);
    } else throw new Error(`Unknown option: ${arg}`);
  }
  if (args.force && args.venue) {
    throw new Error("Use either --force or --venue, not both");
  }
  if (args.simulateSeedClear && !args.dryRun) {
    throw new Error("--simulate-seed-clear only works with --dry-run");
  }
  if (
    (args.release !== undefined || args.expectDeletions !== undefined) &&
    !args.acceptShrink
  ) {
    throw new Error(
      "--release and --expect-deletions only work with --accept-shrink",
    );
  }
  if (args.release !== undefined && !/^\d{8}\.\d{6}$/.test(args.release)) {
    throw new Error("--release needs a release tag like 20261201.073517");
  }
  if (args.acceptShrink) {
    if (!args.venue) throw new Error("--accept-shrink needs --venue <slug>");
    if (
      !args.dryRun &&
      (args.release === undefined || args.expectDeletions === undefined)
    ) {
      throw new Error(
        "--accept-shrink needs --release and --expect-deletions from a dry run (run it with --dry-run first)",
      );
    }
  }
  return args;
}

class Rollback extends Error {}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const db = getDb();

  const pending = await pendingMigrations(db);
  if (pending.length > 0) {
    throw new Error(
      `Database migrations are pending (${pending.join(", ")}). Apply them deliberately with \`pnpm db:migrate\` first.`,
    );
  }

  const options: Omit<IngestOptions, "db"> = {
    client: createClusterflickClient(),
    venues: VENUES,
    mode: args.venue ? "targeted" : args.force ? "forced" : "normal",
    targetSlug: args.venue,
    log: (message: string) => console.log(message),
    cacheDir: args.noCache ? undefined : DEFAULT_CACHE_DIR,
    cleanup: !args.noCleanup,
    ...(args.acceptShrink
      ? {
          acceptShrink: {
            release: args.release ?? null,
            expectDeletions: args.expectDeletions ?? null,
          },
        }
      : {}),
  };

  if (!args.dryRun) {
    const result = await runIngest({ ...options, db });
    printResult("Run", result);
    printSummary(await summariseListings(db, new Date()));
    if (result.kind !== "finished" || result.status === "failed") {
      process.exitCode = 1;
    }
    await pruneCache(DEFAULT_CACHE_DIR);
    return;
  }

  console.log("DRY RUN: every change is rolled back at the end.\n");
  const locked = await withIngestLock(db, async () => {
    try {
      await db.transaction(async (tx) => {
        if (args.simulateSeedClear) {
          const cleared = await clearSeedData(tx, { apply: true });
          console.log(
            `Simulated seed clear: ${cleared.screenings} screenings, ${cleared.venueMappings} venue mappings, ${cleared.films} films, ${cleared.venues} venues.\n`,
          );
        }
        const first = await runIngestUnlocked({ ...options, db: tx });
        printResult("Import", first);
        const summary = await summariseListings(tx, new Date());
        printSummary(summary);

        if (args.acceptShrink) {
          printShrinkReview(args.venue!, first);
        } else if (first.kind === "finished" && first.status !== "failed") {
          await checkIdempotency(options, tx, summary);
        }
        throw new Rollback();
      });
    } catch (error) {
      if (!(error instanceof Rollback)) throw error;
    }
  });
  if (!locked.acquired)
    console.log("Another ingest is running; try again later.");
  console.log("\nRolled back: the database is unchanged.");
  await pruneCache(DEFAULT_CACHE_DIR);
}

/** Runs the same release again (normal, then forced): nothing may change. */
async function checkIdempotency(
  options: Omit<IngestOptions, "db">,
  tx: IngestOptions["db"],
  before: ListingsSummary,
) {
  const again = await runIngestUnlocked({
    ...options,
    mode: "normal",
    targetSlug: undefined,
    db: tx,
  });
  const forced = await runIngestUnlocked({
    ...options,
    mode: "forced",
    targetSlug: undefined,
    db: tx,
  });
  const after = await summariseListings(tx, new Date());
  console.log("\nIdempotency (same release, inside the same transaction):");
  console.log(
    `  normal re-run: ${again.kind === "finished" ? (again.upToDate ? "up to date, nothing downloaded" : `${again.status}, ${again.stats.screenings} screenings`) : again.kind}`,
  );
  console.log(
    `  forced re-run: ${forced.kind === "finished" ? `${forced.status}, ${forced.stats.screenings} upserted, ${forced.stats.deleted} deleted` : forced.kind}`,
  );
  console.log(
    `  totals unchanged: films ${before.films.total} → ${after.films.total}, screenings ${before.screenings.total} → ${after.screenings.total}, venues ${before.venues.total} → ${after.venues.total}`,
  );
}

function printShrinkReview(venue: string, result: IngestResult) {
  if (result.kind !== "finished" || !result.stats.acceptedShrink) return;
  const s = result.stats.acceptedShrink;
  console.log(`\nShrink review for ${venue}, release ${s.release}:`);
  console.log(
    `  stored in range ${s.stored}, incoming ${s.incoming}, would delete ${s.deleted}`,
  );
  console.log("  If that is a genuine change at the cinema, apply it with:");
  console.log(
    `  pnpm ingest --venue ${venue} --accept-shrink --release ${s.release} --expect-deletions ${s.deleted}`,
  );
}

function printResult(label: string, result: IngestResult) {
  if (result.kind === "locked")
    return console.log(`${label}: another ingest is running.`);
  if (result.kind === "refused")
    return console.log(`${label}: refused: ${result.reason}`);
  const { stats } = result;
  console.log(
    `${label} ${result.status}${result.upToDate ? " (up to date)" : ""} · release ${result.releaseTag ?? "?"}${result.error ? ` · ${result.error}` : ""}`,
  );
  console.log(
    `  venues processed ${stats.venues} (complete ${stats.completeVenues}), films ${stats.films}, screenings upserted ${stats.screenings}, deleted ${stats.deleted}`,
  );
  if (stats.missingVenues.length)
    console.log(`  missing from the index: ${stats.missingVenues.join(", ")}`);
  if (stats.failedVenues.length)
    console.log(`  failed: ${stats.failedVenues.join(", ")}`);
  if (stats.cleanup) {
    console.log(
      `  cleanup: ${stats.cleanup.skipped ? `skipped (${stats.cleanup.skipped})` : `${stats.cleanup.screenings} past screenings and ${stats.cleanup.films} films deleted`}`,
    );
  }
  for (const w of stats.warnings) console.log(`  warning: ${w}`);
  // In GitHub Actions, surface problems as annotations on the run.
  if (process.env.GITHUB_ACTIONS === "true") {
    if (result.status !== "succeeded")
      console.log(
        `::warning::Ingest ${result.status}${result.error ? `: ${result.error}` : ""}`,
      );
    for (const w of stats.warnings) console.log(`::warning::${w}`);
  }
}

function printSummary(s: ListingsSummary) {
  console.log("\nDatabase after the run:");
  console.log(
    `  venues ${s.venues.total} by region ${JSON.stringify(s.venues.byRegion)}`,
  );
  console.log(
    `  films ${s.films.total} by identity ${JSON.stringify(s.films.byIdentity)}`,
  );
  console.log(
    `  screenings ${s.screenings.total} (future ${s.screenings.future}, with a venue runtime ${s.screenings.withRuntime})`,
  );
  console.log(
    `  incomplete venues: ${s.incompleteVenues.map((v) => `${v.slug} (${v.reason})`).join("; ") || "none"}`,
  );
  console.log(
    `  stale venues (hidden from pages): ${s.staleVenues.join(", ") || "none"}`,
  );
  console.log(`  possible duplicate screenings: ${s.possibleDuplicates}`);
  console.log(`  seed rows: ${s.seedRows}`);
}

if (process.argv[1]?.endsWith("cli.ts")) {
  main()
    .catch((error: unknown) => {
      console.error("✗ Ingest failed:");
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    })
    .finally(closeDb);
}
