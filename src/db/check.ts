/**
 * Connection check: `pnpm db:check`.
 *
 * Connects with the app's own config and client (env validation → postgres.js →
 * Drizzle) and prints what it connected to. If this works, the app can reach
 * the database.
 */
import { sql } from "drizzle-orm";
import { getServerEnv } from "@/config/env";
import { closeDb, getDb } from "@/db/client";

async function main() {
  const url = new URL(getServerEnv().DATABASE_URL);
  console.log(
    `Connecting to ${url.hostname}:${url.port || 5432}${url.pathname} ...`,
  );

  const rows = await getDb().execute<{
    version: string;
    database: string;
    user: string;
  }>(
    sql`select version() as version, current_database() as database, current_user as user`,
  );
  const { version, database, user } = rows[0];

  console.log("✓ Connected");
  console.log(`  database: ${database}`);
  console.log(`  user:     ${user}`);
  console.log(`  server:   ${version.split(" on ")[0]}`);
}

/**
 * Drizzle wraps driver errors ("Failed query: ..."), and the useful reason
 * (e.g. "connection refused") is in `error.cause`. Collect the whole chain.
 */
function describeError(error: unknown): string {
  const messages: string[] = [];
  let current: unknown = error;
  while (current instanceof Error) {
    const code = "code" in current ? ` [${String(current.code)}]` : "";
    messages.push(`${current.message}${code}`);
    current = current.cause;
  }
  return messages.length > 0 ? messages.join("\n  caused by: ") : String(error);
}

main()
  .catch((error: unknown) => {
    console.error("✗ Database check failed:");
    console.error(describeError(error));
    console.error("Is the database running? Try `pnpm db:up`.");
    process.exitCode = 1;
  })
  .finally(closeDb);
