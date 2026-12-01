/**
 * Throwaway databases for tests, on the same local server as the app's
 * database but never the app's database itself:
 *
 * - `<name>_test`: database integration tests (`pnpm test:db`), emptied
 *   before every test;
 * - `<name>_e2e`: browser tests (`pnpm test:e2e`), reset and filled with the
 *   deterministic seed before every run.
 *
 * Both are wiped by their tests, so the guard is strict: a local host and a
 * name ending in the expected suffix, or nothing runs.
 */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export type TestDatabaseSuffix = "_test" | "_e2e";

export function testDatabaseUrl(
  appDatabaseUrl: string,
  suffix: TestDatabaseSuffix = "_test",
): string {
  const url = new URL(appDatabaseUrl);
  const name = url.pathname.replace(/^\//, "");
  if (!name) throw new Error("DATABASE_URL has no database name");
  const base = name.replace(/_(test|e2e)$/, "");
  url.pathname = `/${base}${suffix}`;
  return url.toString();
}

export function assertSafeTestDatabase(
  databaseUrl: string,
  suffix: TestDatabaseSuffix = "_test",
): void {
  const url = new URL(databaseUrl);
  const name = url.pathname.replace(/^\//, "");
  if (!LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(`Refusing to run database tests against a non-local host`);
  }
  if (!name.endsWith(suffix)) {
    throw new Error(
      `Refusing to run database tests against "${name}": the name must end in ${suffix}`,
    );
  }
}
