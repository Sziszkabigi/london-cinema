import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { cachedVenueFiles, pruneCache } from "./cache";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "lc-cache-test-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const PATH = "/datasets/venues/odeon.co.uk-greenwich.json";
const TAG = "20261201.073517";
const download = () =>
  vi.fn<(path: string) => Promise<unknown>>(async () => [{ showingId: "a" }]);

describe("venue file cache", () => {
  test("the second request for the same release is served from disk", async () => {
    const fetchFile = download();
    const first = cachedVenueFiles(fetchFile, { dir, releaseTag: TAG });
    expect(await first.getVenueFile(PATH)).toEqual([{ showingId: "a" }]);
    const second = cachedVenueFiles(fetchFile, { dir, releaseTag: TAG });
    expect(await second.getVenueFile(PATH)).toEqual([{ showingId: "a" }]);
    expect(fetchFile).toHaveBeenCalledTimes(1);
    expect(second.hits()).toBe(1);
  });

  test("never used across releases", async () => {
    const fetchFile = download();
    await cachedVenueFiles(fetchFile, { dir, releaseTag: TAG }).getVenueFile(
      PATH,
    );
    await cachedVenueFiles(fetchFile, {
      dir,
      releaseTag: "20261201.120000",
    }).getVenueFile(PATH);
    expect(fetchFile).toHaveBeenCalledTimes(2);
  });

  test("a corrupt cached file is ignored and replaced", async () => {
    await mkdir(join(dir, TAG), { recursive: true });
    await writeFile(
      join(dir, TAG, "odeon.co.uk-greenwich.json"),
      '[{"showingId": "a"',
    );
    const fetchFile = download();
    expect(
      await cachedVenueFiles(fetchFile, { dir, releaseTag: TAG }).getVenueFile(
        PATH,
      ),
    ).toEqual([{ showingId: "a" }]);
    expect(fetchFile).toHaveBeenCalledTimes(1);
  });

  test("failed downloads are not cached", async () => {
    const failing = vi.fn(async () => {
      throw new Error("HTTP 503");
    });
    await expect(
      cachedVenueFiles(failing, { dir, releaseTag: TAG }).getVenueFile(PATH),
    ).rejects.toThrow();
    expect(await readdir(dir)).toEqual([]);
  });

  test("odd tags or paths bypass the cache entirely", async () => {
    const fetchFile = download();
    await cachedVenueFiles(fetchFile, {
      dir,
      releaseTag: "../../etc",
    }).getVenueFile(PATH);
    await cachedVenueFiles(fetchFile, { dir, releaseTag: TAG }).getVenueFile(
      "/datasets/index.json",
    );
    expect(fetchFile).toHaveBeenCalledTimes(2);
    expect(await readdir(dir)).toEqual([]);
  });

  test("pruning keeps the newest releases and ignores anything else", async () => {
    for (const name of [
      "20261129.060000",
      "20261130.060000",
      "20261201.060000",
      "20261201.120000",
      "notes",
    ]) {
      await mkdir(join(dir, name));
    }
    expect(await pruneCache(dir, 3)).toEqual(["20261129.060000"]);
    expect((await readdir(dir)).sort()).toEqual([
      "20261130.060000",
      "20261201.060000",
      "20261201.120000",
      "notes",
    ]);
    expect(await pruneCache(join(dir, "missing"))).toEqual([]);
  });
});
