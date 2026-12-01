/**
 * Network access to Clusterflick's datasets: the only module in the
 * Clusterflick source that talks to the network (ADR 0003, decision 12).
 *
 * - Plain, polite HTTP: an honest User-Agent, a 30-second timeout, and up
 *   to 3 retries with exponential backoff (1 s, 2 s, 4 s) for failures that
 *   may be temporary (network errors, timeouts, 408, 429, 5xx, truncated or
 *   unparsable bodies). Other errors (404, 403...) fail at once.
 * - No bot-protection workarounds, ever (ADR 0001): a blocked request is a
 *   failure, not something to get around.
 * - Only clusterflick.com: venue file paths from the index must look like
 *   `/datasets/venues/<id>.json`, and responses must come from the same
 *   origin (a redirect elsewhere is rejected).
 * - Returns parsed JSON. Validation of venue files happens record by record
 *   in `schema.ts`; `latest.json` and `index.json` are validated here, so a
 *   changed licence stops the run before anything else happens.
 *
 * Concurrency (4 downloads at once) and the on-disk cache are the runner's
 * job (Step 4d).
 */
import {
  type ClusterflickIndex,
  describeIssues,
  indexSchema,
  latestSchema,
  VENUE_DATA_PATH,
} from "./schema";

export const CLUSTERFLICK_BASE_URL = "https://clusterflick.com";
export const USER_AGENT = "LondonCinema/0.1";

export type ClusterflickClientOptions = {
  baseUrl?: string;
  /** Injected in tests; defaults to the global `fetch`. */
  fetch?: typeof fetch;
  timeoutMs?: number;
  /** Retries after the first attempt. */
  retries?: number;
  /** Injected in tests to avoid real waiting. */
  sleep?: (ms: number) => Promise<void>;
  /** Larger responses are refused (the biggest venue files are ~0.5 MB). */
  maxBytes?: number;
};

/** A download or format problem. `retryable` says whether retrying may help. */
export class ClusterflickError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = "ClusterflickError";
  }
}

export type ClusterflickClient = ReturnType<typeof createClusterflickClient>;

export function createClusterflickClient(
  options: ClusterflickClientOptions = {},
) {
  const {
    baseUrl = CLUSTERFLICK_BASE_URL,
    fetch: fetchImpl = globalThis.fetch,
    timeoutMs = 30_000,
    retries = 3,
    sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)),
    maxBytes = 20 * 1024 * 1024,
  } = options;
  const origin = new URL(baseUrl).origin;

  async function attempt(url: string): Promise<unknown> {
    let response: Response;
    try {
      response = await fetchImpl(url, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const timedOut =
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError");
      throw new ClusterflickError(
        timedOut
          ? `Timed out after ${timeoutMs / 1000} s`
          : `Network error: ${error instanceof Error ? error.message : String(error)}`,
        true,
      );
    }

    if (response.url && new URL(response.url).origin !== origin) {
      throw new ClusterflickError(
        `Redirected away from ${origin}: refused`,
        false,
      );
    }
    if (!response.ok) {
      const retryable =
        response.status === 408 ||
        response.status === 429 ||
        response.status >= 500;
      throw new ClusterflickError(`HTTP ${response.status}`, retryable);
    }

    const text = await response.text();
    const bytes = Buffer.byteLength(text, "utf8");
    if (bytes > maxBytes) {
      throw new ClusterflickError(`Response too large (${bytes} bytes)`, false);
    }
    // Content-Length is only comparable when the body wasn't compressed
    // (fetch decompresses transparently, and the header counts compressed
    // bytes). A mismatch means the download was cut short.
    const declared = response.headers.get("content-length");
    if (
      declared !== null &&
      !response.headers.has("content-encoding") &&
      Number(declared) !== bytes
    ) {
      throw new ClusterflickError(
        `Truncated download (${bytes} of ${declared} bytes)`,
        true,
      );
    }
    try {
      return JSON.parse(text);
    } catch {
      // Usually a truncated or garbled body: worth another try.
      throw new ClusterflickError("Response is not valid JSON", true);
    }
  }

  async function getJson(path: string): Promise<unknown> {
    const url = new URL(path, baseUrl).toString();
    let lastError: ClusterflickError | undefined;
    for (let i = 0; i <= retries; i++) {
      if (i > 0) await sleep(1000 * 2 ** (i - 1));
      try {
        return await attempt(url);
      } catch (error) {
        if (!(error instanceof ClusterflickError)) throw error;
        lastError = error;
        if (!error.retryable) break;
      }
    }
    throw new ClusterflickError(
      `${path}: ${lastError?.message ?? "failed"}`,
      lastError?.retryable ?? false,
    );
  }

  return {
    /** The current release tag, e.g. "20261201.073517". */
    async getLatestReleaseTag(): Promise<string> {
      const result = latestSchema.safeParse(
        await getJson("/datasets/latest.json"),
      );
      if (!result.success) {
        throw new ClusterflickError(
          `latest.json: ${describeIssues(result.error)}`,
          false,
        );
      }
      return result.data.releases.data.tag;
    },

    /**
     * The venue index, after checking the licence is still CC BY 4.0. The
     * runner compares `releases.data.tag` with the latest tag, and stops if
     * a new release was published in between.
     */
    async getIndex(): Promise<ClusterflickIndex> {
      const result = indexSchema.safeParse(
        await getJson("/datasets/index.json"),
      );
      if (!result.success) {
        throw new ClusterflickError(
          `index.json: ${describeIssues(result.error)}`,
          false,
        );
      }
      return result.data;
    },

    /** A venue's file as parsed JSON (validate with `parseVenueFile`). */
    async getVenueFile(dataPath: string): Promise<unknown> {
      if (!VENUE_DATA_PATH.test(dataPath)) {
        throw new ClusterflickError(
          `Refusing unexpected venue data path: ${dataPath.slice(0, 100)}`,
          false,
        );
      }
      return getJson(dataPath);
    },
  };
}
