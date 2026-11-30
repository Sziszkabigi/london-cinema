import { describe, expect, test } from "vitest";
import { assertSafeSeedTarget } from "./safety";

const LOCAL = "postgres://london_cinema:pw@127.0.0.1:5433/london_cinema";

describe("assertSafeSeedTarget", () => {
  test.each([
    "postgres://u:p@127.0.0.1:5433/db",
    "postgres://u:p@localhost:5433/db",
    "postgres://u:p@[::1]:5433/db",
  ])("allows a local database: %s", (url) => {
    expect(() => assertSafeSeedTarget(url, "development")).not.toThrow();
    expect(() => assertSafeSeedTarget(url, undefined)).not.toThrow();
  });

  test("refuses a hosted database such as Neon", () => {
    const neon =
      "postgresql://user:s3cret@ep-cool-name-123.eu-west-2.aws.neon.tech/london_cinema?sslmode=require";
    expect(() => assertSafeSeedTarget(neon, "development")).toThrow(
      /not local/,
    );
  });

  test("refuses any other remote host", () => {
    expect(() =>
      assertSafeSeedTarget("postgres://u:p@db.example.com/db", undefined),
    ).toThrow(/not local/);
  });

  test("refuses when NODE_ENV is production, even for a local database", () => {
    expect(() => assertSafeSeedTarget(LOCAL, "production")).toThrow(
      /production/,
    );
  });

  test("never includes the password in the error", () => {
    expect(() =>
      assertSafeSeedTarget("postgres://u:s3cret@db.example.com/db", undefined),
    ).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining("s3cret"),
      }),
    );
  });
});
