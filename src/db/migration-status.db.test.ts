import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import { closeDb, getDb } from "./client";
import { pendingMigrations } from "./migration-status";

afterAll(closeDb);

describe("pending migrations", () => {
  test("none on the migrated test database", async () => {
    expect(await pendingMigrations(getDb())).toEqual([]);
  });

  test("a migration in drizzle/ that isn't applied is reported", async () => {
    const dir = await mkdtemp(join(tmpdir(), "lc-migrations-"));
    try {
      const journal = JSON.parse(
        await readFile("drizzle/meta/_journal.json", "utf8"),
      );
      journal.entries.push({
        idx: journal.entries.length,
        version: "7",
        when: 0,
        tag: "9999_future",
        breakpoints: true,
      });
      await mkdir(join(dir, "meta"));
      await writeFile(
        join(dir, "meta", "_journal.json"),
        JSON.stringify(journal),
      );
      expect(await pendingMigrations(getDb(), dir)).toEqual(["9999_future"]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
