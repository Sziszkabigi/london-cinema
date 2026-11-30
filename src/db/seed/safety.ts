/**
 * Guard against seeding anything other than a local development database.
 *
 * Seed data is fake, so writing it to production (Neon) would put invented
 * screenings in front of real users. The seed script calls this before
 * opening any database connection.
 *
 * Two independent checks, either of which blocks seeding:
 * 1. NODE_ENV must not be "production".
 * 2. The database host must be on this machine. Hosted databases (Neon, CI
 *    services with remote hosts, ...) are never `localhost`, so an
 *    accidentally exported production DATABASE_URL is rejected.
 *
 * There's deliberately no override flag. If seeding somewhere else is ever
 * needed, that's a conscious code change.
 */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function assertSafeSeedTarget(
  databaseUrl: string,
  nodeEnv: string | undefined,
): void {
  if (nodeEnv === "production") {
    throw new Error('Refusing to seed: NODE_ENV is "production".');
  }

  const host = new URL(databaseUrl).hostname;
  if (!LOCAL_HOSTS.has(host)) {
    // Show only the host: the full URL contains the password.
    throw new Error(
      `Refusing to seed: database host "${host}" is not local. ` +
        "Seed data is fake and may only be written to the local development " +
        "database (127.0.0.1 / localhost).",
    );
  }
}
