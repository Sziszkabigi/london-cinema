/**
 * On-disk cache of venue files, per release (ADR 0003, decision 12):
 * `.cache/ingest/<release tag>/<venue id>.json` (git-ignored).
 *
 * Saves downloads when a release is processed again: `--force`, retries of
 * failed venues, a dry run followed by the real run, or re-running
 * transforms while developing. It changes nothing about what gets imported:
 *
 * - Keyed by release tag: a file cached for one release is never used for
 *   another.
 * - Only complete, valid JSON is cached (the client has already checked
 *   length and parsed it). Writes are atomic (temporary file, then rename),
 *   so an interrupted run can't leave a half-written file.
 * - A cached file that can't be read or parsed is ignored and downloaded
 *   again.
 * - Only the newest few release folders are kept (`pruneCache`).
 */
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import type { ClusterflickClient } from "./sources/clusterflick/client";

export const DEFAULT_CACHE_DIR = ".cache/ingest";
/** Release folders kept on disk (a few releases' worth, ~15 MB each). */
export const CACHED_RELEASES = 3;

const TAG = /^\d{8}\.\d{6}$/;
const FILE = /^\/datasets\/venues\/([A-Za-z0-9._-]+)\.json$/;

/**
 * Wraps `getVenueFile` with the cache for one release. Returns the original
 * function if the tag or path doesn't look right (never caches by accident).
 */
export function cachedVenueFiles(
  getVenueFile: ClusterflickClient["getVenueFile"],
  { dir, releaseTag }: { dir: string; releaseTag: string },
): { getVenueFile: ClusterflickClient["getVenueFile"]; hits: () => number } {
  let hits = 0;
  if (!TAG.test(releaseTag)) return { getVenueFile, hits: () => 0 };
  const releaseDir = join(dir, releaseTag);

  return {
    hits: () => hits,
    async getVenueFile(dataPath: string) {
      const name = FILE.exec(dataPath)?.[1];
      if (!name) return getVenueFile(dataPath);
      const file = join(releaseDir, `${name}.json`);

      try {
        const cached: unknown = JSON.parse(await readFile(file, "utf8"));
        hits += 1;
        return cached;
      } catch {
        // Not cached yet, or unreadable: download it.
      }

      const json = await getVenueFile(dataPath);
      await mkdir(releaseDir, { recursive: true });
      const temporary = `${file}.${process.pid}.tmp`;
      await writeFile(temporary, JSON.stringify(json));
      await rename(temporary, file);
      return json;
    },
  };
}

/** Deletes all but the newest `keep` release folders. Only touches tag-named folders. */
export async function pruneCache(
  dir: string,
  keep = CACHED_RELEASES,
): Promise<string[]> {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return []; // no cache yet
  }
  const old = entries
    .filter((e) => TAG.test(e))
    .sort()
    .reverse()
    .slice(keep);
  for (const tag of old)
    await rm(join(dir, tag), { recursive: true, force: true });
  return old;
}
