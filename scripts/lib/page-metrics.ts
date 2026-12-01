/**
 * Pure helpers for `pnpm measure` (scripts/measure-pages.ts): page weight
 * metrics and link extraction from rendered HTML. No dependencies beyond
 * Node's zlib, so they're cheap to test.
 */
import { gzipSync } from "node:zlib";

export type PageMetrics = {
  /** UTF-8 bytes of the HTML document. */
  htmlBytes: number;
  /** Bytes after gzip (level 6, like Next.js's compression). */
  gzipBytes: number;
  /** Share (0–1) of the document that is React's embedded payload. */
  reactDataShare: number;
  /** Elements outside <script> tags: a proxy for DOM size. */
  elements: number;
};

const SCRIPT = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;

export function measureHtml(html: string): PageMetrics {
  const htmlBytes = Buffer.byteLength(html, "utf8");
  let reactBytes = 0;
  for (const match of html.matchAll(SCRIPT)) {
    if (match[1].includes("self.__next_f")) {
      reactBytes += Buffer.byteLength(match[0], "utf8");
    }
  }
  const withoutScripts = html.replace(SCRIPT, "");
  const elements = withoutScripts.match(/<[a-zA-Z]/g)?.length ?? 0;
  return {
    htmlBytes,
    gzipBytes: gzipSync(html, { level: 6 }).length,
    reactDataShare: htmlBytes ? reactBytes / htmlBytes : 0,
    elements,
  };
}

/** Every `href` in the document (HTML entities for & decoded). */
export function extractHrefs(html: string): string[] {
  return [...html.matchAll(/<a\b[^>]*?\shref="([^"]*)"/gi)].map((m) =>
    m[1].replace(/&amp;/g, "&"),
  );
}

/** Script URLs loaded by the page. */
export function extractScriptSrcs(html: string): string[] {
  return [
    ...new Set(
      [...html.matchAll(/<script\b[^>]*\ssrc="([^"]+)"/gi)].map((m) => m[1]),
    ),
  ];
}

/**
 * Which internal links the reachability sweep follows: only the site's
 * pages, and only with the parameters that page through content (dates and
 * pages), so the crawl stays finite (filter combinations would explode).
 * Returns the normalised path, or null to skip it.
 */
export function crawlablePath(
  href: string,
  base: string,
  params: readonly string[] = ["date", "page"],
): string | null {
  let url: URL;
  try {
    url = new URL(href, base);
  } catch {
    return null;
  }
  if (url.origin !== new URL(base).origin) return null;
  if (
    !/^\/(films(\/[a-z0-9-]+)?|cinemas(\/[a-z0-9-]+)?)?$/.test(url.pathname)
  ) {
    return null;
  }
  const kept = new URLSearchParams();
  for (const [key, value] of url.searchParams) {
    if (!params.includes(key)) return null; // a filtered view: skip
    kept.append(key, value);
  }
  kept.sort();
  const query = kept.toString();
  return query ? `${url.pathname}?${query}` : url.pathname;
}

/** Formats bytes as "1.82 MB" / "241 KB". */
export function formatBytes(bytes: number): string {
  return bytes >= 1_000_000
    ? `${(bytes / 1_000_000).toFixed(2)} MB`
    : `${Math.round(bytes / 1000)} KB`;
}
