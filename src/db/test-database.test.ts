import { describe, expect, test } from "vitest";
import { assertSafeTestDatabase, testDatabaseUrl } from "./test-database";

describe("test database", () => {
  test("derived from the app's URL by adding _test", () => {
    expect(testDatabaseUrl("postgres://u:p@127.0.0.1:5433/london_cinema")).toBe(
      "postgres://u:p@127.0.0.1:5433/london_cinema_test",
    );
    expect(testDatabaseUrl("postgres://u:p@localhost/x_test")).toBe(
      "postgres://u:p@localhost/x_test",
    );
  });

  test("only local databases whose name ends in _test", () => {
    expect(() =>
      assertSafeTestDatabase(
        "postgres://u:p@127.0.0.1:5433/london_cinema_test",
      ),
    ).not.toThrow();
    expect(() =>
      assertSafeTestDatabase("postgres://u:p@127.0.0.1:5433/london_cinema"),
    ).toThrow(/_test/);
    expect(() =>
      assertSafeTestDatabase("postgres://u:p@db.example.com/x_test"),
    ).toThrow(/non-local/);
  });
});
