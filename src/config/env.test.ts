import { describe, expect, test } from "vitest";
import { parseServerEnv } from "./env";

const LOCAL_URL = "postgres://user:s3cret@127.0.0.1:5433/london_cinema";

describe("parseServerEnv", () => {
  test("accepts a postgres:// URL", () => {
    expect(parseServerEnv({ DATABASE_URL: LOCAL_URL }).DATABASE_URL).toBe(
      LOCAL_URL,
    );
  });

  test("accepts a postgresql:// URL (the form Neon uses)", () => {
    const url = "postgresql://user:pw@ep-x.eu-west-2.aws.neon.tech/db";
    expect(parseServerEnv({ DATABASE_URL: url }).DATABASE_URL).toBe(url);
  });

  test("rejects a missing DATABASE_URL and names the variable", () => {
    expect(() => parseServerEnv({})).toThrow(/DATABASE_URL/);
  });

  test("rejects a URL with the wrong protocol", () => {
    expect(() =>
      parseServerEnv({ DATABASE_URL: "https://example.com" }),
    ).toThrow(/DATABASE_URL/);
  });

  test("never includes the value (which may contain a password) in the error", () => {
    const badUrl = "mysql://user:s3cret@localhost/db";
    expect(() => parseServerEnv({ DATABASE_URL: badUrl })).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining("s3cret"),
      }),
    );
  });
});
