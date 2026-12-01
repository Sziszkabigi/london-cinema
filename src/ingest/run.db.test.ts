import { asc, desc, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import type { VenueConfig } from "@/config/venue-config";
import { closeDb, getDb } from "@/db/client";
import {
  films,
  ingestRuns,
  screenings,
  venueSources,
  venues,
} from "@/db/schema";
import { resetDatabase } from "@/test/db";
import { withIngestLock } from "./guards";
import { type IngestOptions, runIngest, runIngestUnlocked } from "./run";
import { clearSeedData } from "@/db/seed/clear";
import { ClusterflickError } from "./sources/clusterflick/client";

// --- fixtures --------------------------------------------------------------------

const NOW = new Date("2027-01-10T12:00:00Z");
const HOUR = 3_600_000;
const at = (hours: number) => NOW.getTime() + hours * HOUR;

const VENUES: VenueConfig[] = ["alpha", "bravo", "charlie", "delta"].map(
  (id) => ({
    slug: `test-${id}`,
    name: `Test ${id[0].toUpperCase()}${id.slice(1)}`,
    chain: null,
    region: "central",
    neighbourhood: "Soho",
    sources: { clusterflick: `${id}.example` },
    listingsSource: "clusterflick",
  }),
);

type Raw = Record<string, unknown>;
const perf = (time: number, overrides: Raw = {}): Raw => ({
  time,
  screen: "1",
  notes: "",
  bookingUrl: `https://tickets.example/${time}`,
  status: {},
  accessibility: {},
  format: {},
  occasions: {},
  ...overrides,
});
const showing = (
  venue: string,
  id: string,
  times: number[],
  overrides: Raw = {},
): Raw => ({
  showingId: `${venue}-${id}`,
  title: "Alien",
  url: "https://cinema.example/alien",
  category: "movie",
  overview: { categories: [], directors: [], actors: [], duration: 7_020_000 },
  performances: times.map((t) => perf(t)),
  themoviedb: { id: 348 },
  ...overrides,
});
/** A venue file with N screenings of Alien, one per hour from tomorrow. */
const alienFile = (venue: string, n: number) => [
  showing(
    `${venue}.example`,
    "s1",
    Array.from({ length: n }, (_, i) => at(24 + i)),
  ),
];

type Release = {
  tag: string;
  indexTag?: string;
  licence?: string;
  files: Record<string, unknown[] | Error>;
};

/** A fake Clusterflick client serving one release from memory. */
function fakeClient(release: Release) {
  const downloads: string[] = [];
  return {
    downloads,
    client: {
      async getLatestReleaseTag() {
        return release.tag;
      },
      async getIndex() {
        if (release.licence && release.licence !== "CC BY 4.0") {
          throw new ClusterflickError("index.json: Licence changed", false);
        }
        return {
          licence: "CC BY 4.0" as const,
          licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
          terms: "https://clusterflick.com/data-licence/",
          generatedAt: "x",
          releases: { data: { tag: release.indexTag ?? release.tag } },
          venues: Object.fromEntries(
            Object.keys(release.files).map((id) => [
              id,
              {
                name: id,
                address: "1 Test Street, London W1D 7DH, UK",
                geo: { lat: 51.5, lon: -0.13 },
                url: "https://cinema.example",
                data: `/datasets/venues/${id}.json`,
              },
            ]),
          ),
        };
      },
      async getVenueFile(path: string) {
        const id = path.replace("/datasets/venues/", "").replace(".json", "");
        downloads.push(id);
        const file = release.files[id];
        if (file instanceof Error) throw file;
        return structuredClone(file);
      },
    },
  };
}

const allFiles = (n = 10): Record<string, unknown[]> =>
  Object.fromEntries(
    VENUES.map((v) => [v.sources.clusterflick!, alienFile(v.slug.slice(5), n)]),
  );

async function ingest(
  release: Release,
  options: Partial<Omit<IngestOptions, "db">> = {},
) {
  const { client, downloads } = fakeClient(release);
  const result = await runIngest({
    db: getDb(),
    client,
    venues: VENUES,
    now: () => NOW,
    ...options,
  });
  return { result, downloads };
}

const db = () => getDb();
const count = async (table: typeof screenings | typeof films | typeof venues) =>
  (await db().select().from(table)).length;
const mapping = async (slug: string) => {
  const [row] = await db()
    .select({
      lastProcessedRelease: venueSources.lastProcessedRelease,
      lastCompleteSyncAt: venueSources.lastCompleteSyncAt,
      lastCompleteRelease: venueSources.lastCompleteRelease,
      lastAttemptedAt: venueSources.lastAttemptedAt,
      lastError: venueSources.lastError,
    })
    .from(venueSources)
    .innerJoin(venues, eq(venues.id, venueSources.venueId))
    .where(eq(venues.slug, slug));
  return row;
};
const screeningsAt = async (slug: string) =>
  db()
    .select({
      id: screenings.id,
      sourceRef: screenings.sourceRef,
      bookingUrl: screenings.bookingUrl,
    })
    .from(screenings)
    .innerJoin(venues, eq(venues.id, screenings.venueId))
    .where(eq(venues.slug, slug))
    .orderBy(asc(screenings.startsAt));

beforeEach(resetDatabase);
afterAll(closeDb);

// --- tests -------------------------------------------------------------------------

describe("a first run", () => {
  test("imports venues, mappings, films and screenings; every venue complete", async () => {
    const { result } = await ingest({
      tag: "20270110.060000",
      files: allFiles(),
    });
    expect(result).toMatchObject({ kind: "finished", status: "succeeded" });
    expect(await count(venues)).toBe(4);
    expect(await count(screenings)).toBe(40);
    const [alien] = await db().select().from(films);
    expect(alien).toMatchObject({
      slug: "alien-348",
      identityKey: "tmdb:348",
      origin: "ingest",
    });
    const state = await mapping("test-alpha");
    expect(state).toMatchObject({
      lastProcessedRelease: "20270110.060000",
      lastCompleteRelease: "20270110.060000",
      lastError: null,
    });
    expect(state.lastCompleteSyncAt).toEqual(NOW);
    const [venue] = await db()
      .select()
      .from(venues)
      .where(eq(venues.slug, "test-alpha"));
    expect(venue).toMatchObject({
      origin: "ingest",
      area: "central",
      neighbourhood: "Soho",
      address: "1 Test Street, London W1D 7DH",
    });
    const [run] = await db().select().from(ingestRuns);
    expect(run).toMatchObject({
      status: "succeeded",
      mode: "normal",
      releaseTag: "20270110.060000",
    });
  });

  test("the same release again: up to date, nothing downloaded", async () => {
    await ingest({ tag: "20270110.060000", files: allFiles() });
    const { result, downloads } = await ingest({
      tag: "20270110.060000",
      files: allFiles(),
    });
    expect(result).toMatchObject({ status: "succeeded", upToDate: true });
    expect(downloads).toEqual([]);
  });
});

describe("later releases", () => {
  test("a removed screening is deleted; a changed booking URL updates the same row", async () => {
    await ingest({ tag: "r1", files: allFiles() });
    const before = await screeningsAt("test-alpha");

    const files = allFiles();
    const alpha = files["alpha.example"][0] as Raw;
    const perfs = (alpha.performances as Raw[]).filter((_, n) => n !== 4); // a middle one removed
    perfs[0] = { ...perfs[0], bookingUrl: "https://new.example/x" };
    alpha.performances = perfs;
    const { result } = await ingest({ tag: "r2", files });
    expect(result).toMatchObject({ status: "succeeded" });

    const after = await screeningsAt("test-alpha");
    expect(after).toHaveLength(9);
    expect(after[0].id).toBe(before[0].id); // same row, same identity
    expect(after[0].bookingUrl).toBe("https://new.example/x");
  });

  test("never deletes beyond the incoming range (ADR 0002)", async () => {
    await ingest({ tag: "r1", files: allFiles(10) });
    // The file now ends earlier (e.g. a shorter publishing horizon): the
    // later screenings are outside the incoming range, so they're kept.
    await ingest({
      tag: "r2",
      files: { ...allFiles(10), "alpha.example": alienFile("alpha", 6) },
    });
    expect(await screeningsAt("test-alpha")).toHaveLength(10);
    expect((await mapping("test-alpha")).lastError).toBeNull(); // still complete
  });

  test("renamed screens and a different order create no new rows", async () => {
    await ingest({ tag: "r1", files: allFiles() });
    const before = (await screeningsAt("test-alpha")).map((s) => s.id);
    const files = allFiles();
    const alpha = files["alpha.example"][0] as Raw;
    alpha.performances = (alpha.performances as Raw[])
      .map((p, i) => ({ ...p, screen: `Screen ${9 - i}` }))
      .reverse();
    await ingest({ tag: "r2", files });
    expect((await screeningsAt("test-alpha")).map((s) => s.id)).toEqual(before);
  });

  test("a rejected record blocks deletions and doesn't refresh freshness", async () => {
    await ingest(
      { tag: "r1", files: allFiles() },
      { now: () => new Date(NOW.getTime() - 24 * HOUR) },
    );
    const files = allFiles();
    const alpha = files["alpha.example"][0] as Raw;
    const perfs = (alpha.performances as Raw[]).slice(0, 9);
    perfs.push(perf(at(50), { time: "not a time" }));
    alpha.performances = perfs;
    await ingest({ tag: "r2", files });

    expect(await screeningsAt("test-alpha")).toHaveLength(10); // nothing deleted
    const state = await mapping("test-alpha");
    expect(state.lastProcessedRelease).toBe("r2");
    expect(state.lastCompleteRelease).toBe("r1"); // freshness not refreshed
    expect(state.lastError).toContain("failed validation");
  });

  test("an empty file deletes nothing and isn't complete", async () => {
    await ingest({ tag: "r1", files: allFiles() });
    await ingest({ tag: "r2", files: { ...allFiles(), "alpha.example": [] } });
    expect(await screeningsAt("test-alpha")).toHaveLength(10);
    expect((await mapping("test-alpha")).lastError).toContain("empty file");
  });

  test("the 50% guard: a large drop deletes nothing", async () => {
    await ingest({ tag: "r1", files: allFiles(10) });
    const files = allFiles(10);
    const alpha = files["alpha.example"][0] as Raw;
    // 4 of 10 left, spread over the same range (first and last kept).
    alpha.performances = (alpha.performances as Raw[]).filter((_, n) =>
      [0, 3, 6, 9].includes(n),
    );
    await ingest({ tag: "r2", files });
    expect(await screeningsAt("test-alpha")).toHaveLength(10);
    expect((await mapping("test-alpha")).lastError).toContain("deletion guard");
  });

  test("past screenings are never deleted", async () => {
    // Release 1 lists screenings from 2 hours ago onwards (seen from earlier).
    const early = new Date(NOW.getTime() - 3 * HOUR);
    await ingest(
      {
        tag: "r1",
        files: {
          ...allFiles(),
          "alpha.example": [
            showing("alpha.example", "s1", [at(-2), at(24), at(25)]),
          ],
        },
      },
      { now: () => early },
    );
    // Release 2 (now): the past one is gone from the file.
    await ingest({
      tag: "r2",
      files: {
        ...allFiles(),
        "alpha.example": [showing("alpha.example", "s1", [at(24), at(25)])],
      },
    });
    expect(await screeningsAt("test-alpha")).toHaveLength(3);
  });
});

describe("failures and retries", () => {
  test("a failed download writes nothing for that venue and is retried in the same release", async () => {
    const files = {
      ...allFiles(),
      "alpha.example": new ClusterflickError("Truncated download", true),
    };
    const { result } = await ingest({ tag: "r1", files });
    expect(result).toMatchObject({ status: "partial" }); // 1 of 4 = 25%
    expect(await screeningsAt("test-alpha")).toHaveLength(0);

    const { downloads } = await ingest({ tag: "r1", files: allFiles() });
    expect(downloads).toEqual(["alpha.example"]); // only the failed venue
    expect(await screeningsAt("test-alpha")).toHaveLength(10);
  });

  test("more than 25% of downloads failing: the run fails", async () => {
    const err = () => new ClusterflickError("HTTP 503", true);
    const { result } = await ingest({
      tag: "r1",
      files: { ...allFiles(), "alpha.example": err(), "bravo.example": err() },
    });
    expect(result).toMatchObject({ status: "failed" });
    expect(await screeningsAt("test-charlie")).toHaveLength(10); // others kept
  });

  test("a missing venue is a warning; the run succeeds and re-checks it next time", async () => {
    await ingest({ tag: "r1", files: allFiles() });
    const files = allFiles();
    delete files["delta.example"];
    const { result } = await ingest({ tag: "r2", files });
    expect(result).toMatchObject({ status: "succeeded", upToDate: false });
    if (result.kind === "finished")
      expect(result.stats.missingVenues).toEqual(["test-delta"]);
    const state = await mapping("test-delta");
    expect(state.lastError).toBe("Missing from source index");
    expect(state.lastProcessedRelease).toBe("r1");
    expect(await screeningsAt("test-delta")).toHaveLength(10); // kept

    const again = await ingest({ tag: "r2", files });
    expect(again.result).toMatchObject({ upToDate: false }); // still re-checked
    expect(again.downloads).toEqual([]);
  });

  test("more than 25% of venues missing: aborted before any listings are written", async () => {
    const { result } = await ingest({
      tag: "r1",
      files: {
        "alpha.example": alienFile("alpha", 3),
        "bravo.example": alienFile("bravo", 3),
      },
    });
    expect(result).toMatchObject({ status: "failed" });
    expect(await count(screenings)).toBe(0);
  });

  test("a new release between latest.json and index.json: nothing written", async () => {
    const { result } = await ingest({
      tag: "r1",
      indexTag: "r2",
      files: allFiles(),
    });
    expect(result).toMatchObject({ status: "failed" });
    expect(await count(screenings)).toBe(0);
  });

  test("a changed licence: the run fails before writing listings", async () => {
    const { result } = await ingest({
      tag: "r1",
      licence: "CC BY-NC 4.0",
      files: allFiles(),
    });
    expect(result).toMatchObject({
      status: "failed",
      error: expect.stringContaining("Licence"),
    });
    expect(await count(screenings)).toBe(0);
  });
});

describe("modes", () => {
  test("--force reprocesses everything; --venue only one venue", async () => {
    await ingest({ tag: "r1", files: allFiles() });
    const forced = await ingest(
      { tag: "r1", files: allFiles() },
      { mode: "forced" },
    );
    expect(forced.downloads.sort()).toEqual([
      "alpha.example",
      "bravo.example",
      "charlie.example",
      "delta.example",
    ]);
    const targeted = await ingest(
      { tag: "r1", files: allFiles() },
      { mode: "targeted", targetSlug: "test-bravo" },
    );
    expect(targeted.downloads).toEqual(["bravo.example"]);
    const runs = await db()
      .select({ mode: ingestRuns.mode, status: ingestRuns.status })
      .from(ingestRuns)
      .orderBy(asc(ingestRuns.id));
    expect(runs).toEqual([
      { mode: "normal", status: "succeeded" },
      { mode: "forced", status: "succeeded" },
      { mode: "targeted", status: "succeeded" },
    ]);
  });
});

describe("--accept-shrink (reviewed, venue- and release-specific)", () => {
  /** Release r1: 10 screenings at alpha. Release r2: 4 of them, so the guard trips. */
  async function trippedGuard() {
    await ingest({ tag: "r1", files: allFiles(10) });
    const files = allFiles(10);
    const alpha = files["alpha.example"][0] as Raw;
    alpha.performances = (alpha.performances as Raw[]).filter((_, n) =>
      [0, 3, 6, 9].includes(n),
    );
    await ingest({ tag: "r2", files });
    expect((await mapping("test-alpha")).lastError).toContain(
      "deletion guard tripped",
    );
    return files;
  }
  const targeted = (release: string | null, expectDeletions: number | null) =>
    ({
      mode: "targeted",
      targetSlug: "test-alpha",
      acceptShrink: { release, expectDeletions },
    }) as const;

  test("the reviewed venue, release and count: deletions applied, venue complete again", async () => {
    const files = await trippedGuard();
    const { result } = await ingest({ tag: "r2", files }, targeted("r2", 6));
    expect(result).toMatchObject({ status: "succeeded" });
    if (result.kind !== "finished") throw new Error("expected a finished run");
    expect(result.stats.acceptedShrink).toEqual({
      venue: "test-alpha",
      release: "r2",
      stored: 10,
      incoming: 4,
      deleted: 6,
    });
    expect(await screeningsAt("test-alpha")).toHaveLength(4);
    expect(await mapping("test-alpha")).toMatchObject({
      lastError: null,
      lastCompleteRelease: "r2",
    });
    const [run] = await db()
      .select()
      .from(ingestRuns)
      .orderBy(desc(ingestRuns.id))
      .limit(1);
    expect(run.stats?.acceptedShrink?.deleted).toBe(6);
  });

  test("a different release than the one reviewed: refused, nothing written", async () => {
    const files = await trippedGuard();
    const { result } = await ingest({ tag: "r3", files }, targeted("r2", 6));
    expect(result).toMatchObject({
      status: "failed",
      error: expect.stringContaining("reviewed for release r2"),
    });
    expect(await screeningsAt("test-alpha")).toHaveLength(10);
  });

  test("a different number of deletions than reviewed: the venue is rolled back", async () => {
    const files = await trippedGuard();
    const { result } = await ingest({ tag: "r2", files }, targeted("r2", 5));
    expect(result).toMatchObject({ status: "failed" });
    if (result.kind === "finished")
      expect(result.stats.failedVenues).toEqual(["test-alpha"]);
    expect(await screeningsAt("test-alpha")).toHaveLength(10);
    expect((await mapping("test-alpha")).lastError).toContain(
      "deletion guard tripped",
    );
  });

  test("refused when the guard didn't trip for this venue and release", async () => {
    await ingest({ tag: "r1", files: allFiles(10) });
    const { result } = await ingest(
      { tag: "r1", files: allFiles(10) },
      targeted("r1", 0),
    );
    expect(result).toMatchObject({
      status: "failed",
      error: expect.stringContaining("nothing to accept"),
    });
  });

  test("tied to one venue: other venues are untouched", async () => {
    const files = await trippedGuard();
    const before = await screeningsAt("test-bravo");
    await ingest({ tag: "r2", files }, targeted("r2", 6));
    expect(await screeningsAt("test-bravo")).toEqual(before);
  });

  test("never without --venue", async () => {
    const files = await trippedGuard();
    const { result } = await ingest(
      { tag: "r2", files },
      {
        mode: "normal",
        acceptShrink: { release: "r2", expectDeletions: 6 },
      },
    );
    expect(result).toMatchObject({
      status: "failed",
      error: expect.stringContaining("needs --venue"),
    });
    expect(await screeningsAt("test-alpha")).toHaveLength(10);
  });

  test("an empty file can never be accepted", async () => {
    await ingest({ tag: "r1", files: allFiles(10) });
    const files = { ...allFiles(10), "alpha.example": [] };
    await ingest({ tag: "r2", files });
    const { result } = await ingest({ tag: "r2", files }, targeted("r2", 10));
    expect(result).toMatchObject({ status: "failed" });
    expect(await screeningsAt("test-alpha")).toHaveLength(10);
  });
});

describe("cleanup after a run", () => {
  test("runs after a successful run and is recorded; never after a failed one", async () => {
    const { result } = await ingest({ tag: "r1", files: allFiles() });
    if (result.kind !== "finished") throw new Error("expected a finished run");
    expect(result.stats.cleanup).toEqual({ screenings: 0, films: 0 });

    const failed = await ingest({
      tag: "r2",
      indexTag: "r3",
      files: allFiles(),
    });
    if (failed.result.kind !== "finished")
      throw new Error("expected a finished run");
    expect(failed.result.status).toBe("failed");
    expect(failed.result.stats.cleanup).toBeUndefined();
  });

  test("runs after a partial run too", async () => {
    const { result } = await ingest({
      tag: "r1",
      files: {
        ...allFiles(),
        "alpha.example": new ClusterflickError("HTTP 503", true),
      },
    });
    if (result.kind !== "finished") throw new Error("expected a finished run");
    expect(result.status).toBe("partial");
    expect(result.stats.cleanup).toEqual({ screenings: 0, films: 0 });
  });

  test("never when the run is refused (seed data) or locked out", async () => {
    await db()
      .insert(films)
      .values({ slug: "s", title: "S", identityKey: "tmdb:1", origin: "seed" });
    const refused = await ingest({ tag: "r1", files: allFiles() });
    expect(refused.result).toMatchObject({ kind: "refused" });
    expect(await db().select().from(ingestRuns)).toEqual([]); // no run, no cleanup
  });

  test("never with --no-cleanup", async () => {
    const { result } = await ingest(
      { tag: "r1", files: allFiles() },
      { cleanup: false },
    );
    if (result.kind !== "finished") throw new Error("expected a finished run");
    expect(result.stats.cleanup).toBeUndefined();
  });

  test("records when each film was last seen", async () => {
    await ingest({ tag: "r1", files: allFiles() });
    const [alien] = await db().select().from(films);
    expect(alien.lastSeenAt).toEqual(NOW);
  });
});

describe("dry runs", () => {
  test("seed clear + import inside a rolled-back transaction leave nothing behind", async () => {
    await db()
      .insert(films)
      .values({ slug: "s", title: "S", identityKey: "tmdb:1", origin: "seed" });
    const { client } = fakeClient({ tag: "r1", files: allFiles() });
    let seen = 0;
    await db()
      .transaction(async (tx) => {
        await clearSeedData(tx, { apply: true });
        const result = await runIngestUnlocked({
          db: tx,
          client,
          venues: VENUES,
          now: () => NOW,
        });
        expect(result).toMatchObject({ status: "succeeded" });
        seen = (await tx.select().from(screenings)).length;
        throw new Error("rollback");
      })
      .catch((e: Error) => expect(e.message).toBe("rollback"));
    expect(seen).toBe(40); // the import did happen inside the transaction...
    expect(await count(screenings)).toBe(0); // ...and was rolled back
    expect(await count(venues)).toBe(0);
    expect(await db().select().from(ingestRuns)).toEqual([]);
    expect(await db().select().from(films)).toHaveLength(1); // the seed film is back
  });
});

describe("guards", () => {
  test("refuses while any seed data exists, and writes nothing", async () => {
    await db()
      .insert(films)
      .values({ slug: "s", title: "S", identityKey: "tmdb:1", origin: "seed" });
    const { result, downloads } = await ingest({
      tag: "r1",
      files: allFiles(),
    });
    expect(result).toMatchObject({ kind: "refused" });
    expect(downloads).toEqual([]);
    expect(await count(venues)).toBe(0);
    expect(await db().select().from(ingestRuns)).toEqual([]);
  });

  test("a second ingest can't run while one holds the lock", async () => {
    const outer = await withIngestLock(getDb(), async () => {
      const { result } = await ingest({ tag: "r1", files: allFiles() });
      return result;
    });
    expect(outer).toEqual({ acquired: true, value: { kind: "locked" } });
    expect(await count(screenings)).toBe(0);
  });
});

describe("film identity across releases", () => {
  test("an unmatched film that gains a TMDB match keeps its row and URL", async () => {
    const unmatched = { themoviedb: undefined, title: "Alien" };
    await ingest({
      tag: "r1",
      files: {
        ...allFiles(),
        "alpha.example": [
          showing("alpha.example", "s9", [at(24), at(25)], {
            ...unmatched,
            showingId: "alpha.example-s9",
            title: "The Lost Film",
            themoviedb: undefined,
          }),
        ],
      },
    });
    const [before] = await db()
      .select()
      .from(films)
      .where(eq(films.title, "The Lost Film"));
    expect(before.identityKey).toBe("title:the lost film");

    await ingest({
      tag: "r2",
      files: {
        ...allFiles(),
        "alpha.example": [
          showing("alpha.example", "s9", [at(24), at(25)], {
            showingId: "alpha.example-s9",
            title: "The Lost Film",
            themoviedb: { id: 999 },
          }),
        ],
      },
    });
    const [after] = await db()
      .select()
      .from(films)
      .where(eq(films.id, before.id));
    expect(after).toMatchObject({
      slug: before.slug,
      identityKey: "tmdb:999",
      tmdbId: 999,
    });
  });

  test("a shorts package merges across venues, partial imports and orders; runtimes kept per screening", async () => {
    const bearHunt = (venue: string, title: string, minutes: number) => [
      showing(`${venue}.example`, "bh", [at(24)], {
        category: "shorts",
        title,
        themoviedb: undefined,
        themoviedbs: [{ id: 644120 }, { id: 431591 }],
        overview: {
          categories: [],
          directors: [],
          actors: [],
          duration: minutes * 60_000,
          classification: "U",
        },
      }),
    ];
    const files = {
      ...allFiles(),
      "alpha.example": bearHunt(
        "alpha",
        "We're Going on a Bear Hunt + The Tiger Who Came To Tea",
        53,
      ),
      "bravo.example": bearHunt(
        "bravo",
        "We're Going on a Bear Hunt+Tiger Who Came to...",
        59,
      ),
      "charlie.example": bearHunt(
        "charlie",
        "We're Going on a Bear Hunt + The Tiger Who Came to Tea",
        60,
      ),
    };
    // A partial import first (one venue), then everything, in reverse order.
    await ingest(
      { tag: "r1", files },
      { mode: "targeted", targetSlug: "test-bravo" },
    );
    await ingest({ tag: "r1", files }, { venues: [...VENUES].reverse() });

    const packages = await db()
      .select()
      .from(films)
      .where(eq(films.identityKey, "package:431591+644120"));
    expect(packages).toHaveLength(1);
    expect(packages[0].componentTmdbIds).toEqual([431591, 644120]);
    // First created from the cut-short title, then the complete one wins.
    expect(packages[0].title).not.toMatch(/\.\.\.$/);
    const runtimes = await db()
      .select({ minutes: screenings.runtimeMinutes })
      .from(screenings)
      .where(eq(screenings.filmId, packages[0].id));
    expect(runtimes.map((r) => r.minutes).sort()).toEqual([53, 59, 60]);
  });

  test("generic titles never merge across venues", async () => {
    const secret = (venue: string) => [
      showing(`${venue}.example`, "sx", [at(30)], {
        title: "Secret Screening",
        themoviedb: undefined,
      }),
    ];
    await ingest({
      tag: "r1",
      files: {
        ...allFiles(),
        "alpha.example": secret("alpha"),
        "bravo.example": secret("bravo"),
      },
    });
    const rows = await db()
      .select({ key: films.identityKey, slug: films.slug })
      .from(films)
      .where(eq(films.title, "Secret Screening"))
      .orderBy(asc(films.slug));
    expect(rows).toEqual([
      {
        key: "event:clusterflick/alpha.example/alpha.example-sx",
        slug: "secret-screening",
      },
      {
        key: "event:clusterflick/bravo.example/bravo.example-sx",
        slug: "secret-screening-2",
      },
    ]);
  });

  test("conflicting evidence under one title is reported for review", async () => {
    const play = (venue: string, minutes: number) => [
      showing(`${venue}.example`, "nt", [at(30)], {
        title: "National Theatre Live: Hay Fever",
        themoviedb: undefined,
        overview: {
          categories: [],
          directors: [],
          actors: [],
          duration: minutes * 60_000,
        },
      }),
    ];
    const { result } = await ingest({
      tag: "r1",
      files: {
        ...allFiles(),
        "alpha.example": play("alpha", 126),
        "bravo.example": play("bravo", 160),
      },
    });
    if (result.kind !== "finished") throw new Error("expected a finished run");
    expect(result.stats.warnings).toContain(
      "title:national theatre live hay fever: runtimes differ (126–160 min); check it's one film",
    );
    expect(
      await db()
        .select()
        .from(films)
        .where(eq(films.title, "National Theatre Live: Hay Fever")),
    ).toHaveLength(1);
  });

  test("double bills stay standalone programmes", async () => {
    await ingest({
      tag: "r1",
      files: {
        ...allFiles(),
        "alpha.example": [
          showing("alpha.example", "db1", [at(24)], {
            category: "multiple-movies",
            title: "Alien + Aliens",
            themoviedb: undefined,
            themoviedbs: [{ id: 679 }, { id: 348 }],
          }),
        ],
      },
    });
    const [programme] = await db()
      .select()
      .from(films)
      .where(eq(films.kind, "programme"));
    expect(programme).toMatchObject({
      identityKey: "programme:clusterflick/alpha.example/alpha.example-db1",
      tmdbId: null,
      componentTmdbIds: [348, 679],
      slug: "alien-aliens",
    });
  });
});
