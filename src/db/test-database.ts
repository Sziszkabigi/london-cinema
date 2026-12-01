/**
 * The integration-test database: the app's database name plus "_test"
 * (e.g. london_cinema → london_cinema_test), on the same local server.
 *
 * Tests truncate every table, so the guard is strict: a local host and a
 * name ending in "_test", or nothing runs.
 */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function testDatabaseUrl(appDatabaseUrl: string): string {
  const url = new URL(appDatabaseUrl);
  const name = url.pathname.replace(/^\//, "");
  if (!name) throw new Error("DATABASE_URL has no database name");
  url.pathname = `/${name.endsWith("_test") ? name : `${name}_test`}`;
  return url.toString();
}

export function assertSafeTestDatabase(databaseUrl: string): void {
  const url = new URL(databaseUrl);
  const name = url.pathname.replace(/^\//, "");
  if (!LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(`Refusing to run database tests against a non-local host`);
  }
  if (!name.endsWith("_test")) {
    throw new Error(
      `Refusing to run database tests against "${name}": the name must end in _test`,
    );
  }
}
