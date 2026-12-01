/**
 * `pnpm db:seed:clear`: shows what would be deleted (dry run, the default).
 * `pnpm db:seed:clear --confirm`: deletes it.
 *
 * Local development database only (the same guard as the seed). See
 * clear.ts for exactly which rows can be deleted.
 */
import { getServerEnv } from "@/config/env";
import { closeDb, getDb } from "@/db/client";
import { clearSeedData } from "./clear";
import { assertSafeSeedTarget } from "./safety";

async function main() {
  const args = process.argv.slice(2);
  const unknown = args.filter((a) => a !== "--confirm");
  if (unknown.length > 0)
    throw new Error(`Unknown option(s): ${unknown.join(" ")}`);
  const apply = args.includes("--confirm");

  const { DATABASE_URL } = getServerEnv();
  assertSafeSeedTarget(DATABASE_URL, process.env.NODE_ENV);

  const report = await clearSeedData(getDb(), { apply });
  const verb = apply ? "Deleted" : "Would delete";
  console.log(`${apply ? "Seed data cleared" : "Dry run: nothing changed"}.`);
  console.log(
    `${verb}: ${report.screenings} seed screenings, ${report.venueMappings} seed venue mappings, ${report.films} seed films, ${report.venues} seed venues.`,
  );
  if (report.keptFilms.length || report.keptVenues.length) {
    console.log(
      `Kept (non-seed data refers to them): films ${report.keptFilms.join(", ") || "none"}; venues ${report.keptVenues.join(", ") || "none"}.`,
    );
  }
  if (!apply) console.log("Run again with --confirm to delete.");
}

main()
  .catch((error: unknown) => {
    console.error("✗ Seed clear failed:");
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(closeDb);
