/**
 * `pnpm ingest`: import listings from Clusterflick (ADR 0003).
 *
 *   pnpm ingest                       normal run (new or retried venues only)
 *   pnpm ingest --force               reprocess every venue for this release
 *   pnpm ingest --venue <slug>        one venue only
 *   pnpm ingest --dry-run [...]       do everything, report, then roll back
 *   pnpm ingest --dry-run --simulate-seed-clear
 *                                     also clear seed data first, inside the
 *                                     same rolled-back transaction (to preview
 *                                     the first real import)
 *
 * A dry run downloads real data and runs every step against the real
 * database inside one transaction, then rolls it back: nothing is kept. It
 * also checks idempotency by running again (normal, then --force) inside the
 * same transaction.
 */
import { VENUES } from "@/config/venues";
import { closeDb, getDb } from "@/db/client";
import { clearSeedData } from "@/db/seed/clear";
import { withIngestLock } from "./guards";
import { summariseListings, type ListingsSummary } from "./report";
import { type IngestResult, runIngest, runIngestUnlocked } from "./run";
import { createClusterflickClient } from "./sources/clusterflick/client";

type Args = {
  dryRun: boolean;
  force: boolean;
  venue?: string;
  simulateSeedClear: boolean;
};

export function parseArgs(argv: readonly string[]): Args {
  const args: Args = { dryRun: false, force: false, simulateSeedClear: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--force") args.force = true;
    else if (arg === "--simulate-seed-clear") args.simulateSeedClear = true;
    else if (arg === "--venue") {
      const slug = argv[++i];
      if (!slug || slug.startsWith("--"))
        throw new Error("--venue needs a venue slug");
      args.venue = slug;
    } else throw new Error(`Unknown option: ${arg}`);
  }
  if (args.force && args.venue)
    throw new Error("Use either --force or --venue, not both");
  if (args.simulateSeedClear && !args.dryRun) {
    throw new Error("--simulate-seed-clear only works with --dry-run");
  }
  return args;
}

class Rollback extends Error {}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const db = getDb();
  const client = createClusterflickClient();
  const mode = args.venue ? "targeted" : args.force ? "forced" : "normal";
  const log = (message: string) => console.log(message);
  const base = {
    client,
    venues: VENUES,
    mode,
    targetSlug: args.venue,
    log,
  } as const;

  if (!args.dryRun) {
    const result = await runIngest({ ...base, db });
    printResult("Run", result);
    printSummary(await summariseListings(db, new Date()));
    if (result.kind !== "finished" || result.status === "failed")
      process.exitCode = 1;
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
        const first = await runIngestUnlocked({ ...base, db: tx });
        printResult("Import", first);
        const summary = await summariseListings(tx, new Date());
        printSummary(summary);

        // Idempotency: the same release again changes nothing.
        if (first.kind === "finished" && first.status !== "failed") {
          const again = await runIngestUnlocked({
            ...base,
            mode: "normal",
            db: tx,
          });
          const forced = await runIngestUnlocked({
            ...base,
            mode: "forced",
            targetSlug: undefined,
            db: tx,
          });
          const after = await summariseListings(tx, new Date());
          console.log(
            "\nIdempotency (same release, inside the same transaction):",
          );
          console.log(
            `  normal re-run: ${again.kind === "finished" ? (again.upToDate ? "up to date, nothing downloaded" : `${again.status}, ${again.stats.screenings} screenings`) : again.kind}`,
          );
          console.log(
            `  forced re-run: ${forced.kind === "finished" ? `${forced.status}, ${forced.stats.screenings} upserted, ${forced.stats.deleted} deleted` : forced.kind}`,
          );
          console.log(
            `  totals unchanged: films ${summary.films.total} → ${after.films.total}, screenings ${summary.screenings.total} → ${after.screenings.total}, venues ${summary.venues.total} → ${after.venues.total}`,
          );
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
  for (const w of stats.warnings) console.log(`  warning: ${w}`);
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
