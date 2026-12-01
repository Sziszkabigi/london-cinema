import { describe, expect, test, vi } from "vitest";
import {
  ClusterflickError,
  createClusterflickClient,
  USER_AGENT,
} from "./client";

const latest = {
  generatedAt: "x",
  releases: { data: { tag: "20261201.073517" } },
};
const index = {
  licence: "CC BY 4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
  terms: "https://clusterflick.com/data-licence/",
  generatedAt: "x",
  releases: { data: { tag: "20261201.073517" } },
  venues: {},
};

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, ...init });

/** A client whose fetch replies with the given responses in order. */
function clientWith(...replies: (Response | Error)[]) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => {
    const next = replies.shift();
    if (!next) throw new Error("no more replies");
    if (next instanceof Error) throw next;
    return next;
  });
  const sleep = vi.fn<(ms: number) => Promise<void>>(async () => {});
  const client = createClusterflickClient({ fetch, sleep });
  return { client, fetch, sleep };
}

describe("requests", () => {
  test("polite request: our User-Agent, JSON, a timeout signal", async () => {
    const { client, fetch } = clientWith(json(latest));
    await expect(client.getLatestReleaseTag()).resolves.toBe("20261201.073517");
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://clusterflick.com/datasets/latest.json");
    expect(new Headers(init?.headers).get("User-Agent")).toBe(USER_AGENT);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  test("venue files only from /datasets/venues/ on clusterflick.com", async () => {
    const { client, fetch } = clientWith(json([]));
    await expect(
      client.getVenueFile("/datasets/venues/odeon.co.uk-greenwich.json"),
    ).resolves.toEqual([]);
    expect(fetch.mock.calls[0][0]).toBe(
      "https://clusterflick.com/datasets/venues/odeon.co.uk-greenwich.json",
    );

    for (const path of [
      "https://evil.example/datasets/venues/x.json",
      "//evil.example/datasets/venues/x.json",
      "/datasets/venues/../index.json",
      "/datasets/other/x.json",
    ]) {
      await expect(client.getVenueFile(path)).rejects.toThrow(/Refusing/);
    }
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test("a redirect to another origin is refused", async () => {
    const redirected = json([]);
    Object.defineProperty(redirected, "url", {
      value: "https://evil.example/x.json",
    });
    const { client } = clientWith(redirected);
    await expect(
      client.getVenueFile("/datasets/venues/x.json"),
    ).rejects.toThrow(/Redirected away/);
  });
});

describe("retries", () => {
  test("temporary failures are retried with backoff (1 s, 2 s)", async () => {
    const { client, sleep } = clientWith(
      new Response("", { status: 503 }),
      new TypeError("fetch failed"),
      json(latest),
    );
    await expect(client.getLatestReleaseTag()).resolves.toBe("20261201.073517");
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([1000, 2000]);
  });

  test("timeouts are retried", async () => {
    const timeout = new DOMException("timed out", "TimeoutError");
    const { client } = clientWith(timeout as unknown as Error, json(latest));
    await expect(client.getLatestReleaseTag()).resolves.toBe("20261201.073517");
  });

  test("gives up after 3 retries (4 attempts)", async () => {
    const { client, fetch } = clientWith(
      ...Array.from({ length: 4 }, () => new Response("", { status: 502 })),
    );
    const error = await client.getLatestReleaseTag().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ClusterflickError);
    expect((error as ClusterflickError).message).toContain("HTTP 502");
    expect((error as ClusterflickError).retryable).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  test("404 and 403 fail at once (no retries, no workarounds)", async () => {
    for (const status of [404, 403]) {
      const { client, fetch } = clientWith(new Response("", { status }));
      await expect(client.getLatestReleaseTag()).rejects.toThrow(
        `HTTP ${status}`,
      );
      expect(fetch).toHaveBeenCalledTimes(1);
    }
  });

  test("a truncated body (Content-Length mismatch) is retried", async () => {
    const body = JSON.stringify(latest);
    const truncated = new Response(body.slice(0, 20), {
      headers: { "content-length": String(body.length) },
    });
    const { client, fetch } = clientWith(truncated, json(latest));
    await expect(client.getLatestReleaseTag()).resolves.toBe("20261201.073517");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test("invalid JSON is retried, then reported", async () => {
    const { client } = clientWith(
      ...Array.from({ length: 4 }, () => new Response('[{"showingId": "x"')),
    );
    await expect(
      client.getVenueFile("/datasets/venues/x.json"),
    ).rejects.toThrow(/not valid JSON/);
  });

  test("an oversized response is refused without retrying", async () => {
    const fetch = vi.fn(async () => new Response("x".repeat(100)));
    const client = createClusterflickClient({
      fetch: fetch as unknown as typeof globalThis.fetch,
      maxBytes: 10,
      sleep: async () => {},
    });
    await expect(
      client.getVenueFile("/datasets/venues/x.json"),
    ).rejects.toThrow(/too large/);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("validation of latest.json and index.json", () => {
  test("a changed licence stops the run", async () => {
    const { client } = clientWith(json({ ...index, licence: "CC BY-NC 4.0" }));
    await expect(client.getIndex()).rejects.toThrow(/Licence changed/);
  });

  test("a malformed release tag is rejected", async () => {
    const { client } = clientWith(
      json({ ...latest, releases: { data: { tag: "latest" } } }),
    );
    await expect(client.getLatestReleaseTag()).rejects.toThrow(/release tag/);
  });

  test("a valid index is returned", async () => {
    const { client } = clientWith(json(index));
    await expect(client.getIndex()).resolves.toMatchObject({
      licence: "CC BY 4.0",
    });
  });
});
