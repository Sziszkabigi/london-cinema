import { describe, expect, test } from "vitest";
import { assertSafeTestDatabase, testDatabaseUrl } from "./test-database";

const APP = "postgres://u:p@127.0.0.1:5433/london_cinema";

describe("test databases", () => {
  test("derived from the app's URL by adding a suffix", () => {
    expect(testDatabaseUrl(APP)).toBe(
      "postgres://u:p@127.0.0.1:5433/london_cinema_test",
    );
    expect(testDatabaseUrl(APP, "_e2e")).toBe(
      "postgres://u:p@127.0.0.1:5433/london_cinema_e2e",
    );
    // Already a test database: never doubled, and switching suffix is clean.
    expect(testDatabaseUrl("postgres://u:p@localhost/x_test")).toBe(
      "postgres://u:p@localhost/x_test",
    );
    expect(testDatabaseUrl("postgres://u:p@localhost/x_test", "_e2e")).toBe(
      "postgres://u:p@localhost/x_e2e",
    );
  });

  test("only local databases whose name ends in the expected suffix", () => {
    expect(() => assertSafeTestDatabase(`${APP}_test`)).not.toThrow();
    expect(() => assertSafeTestDatabase(`${APP}_e2e`, "_e2e")).not.toThrow();
    expect(() => assertSafeTestDatabase(APP)).toThrow(/_test/);
    expect(() => assertSafeTestDatabase(APP, "_e2e")).toThrow(/_e2e/);
    expect(() => assertSafeTestDatabase(`${APP}_test`, "_e2e")).toThrow(/_e2e/);
    expect(() =>
      assertSafeTestDatabase("postgres://u:p@db.example.com/x_e2e", "_e2e"),
    ).toThrow(/non-local/);
  });
});
