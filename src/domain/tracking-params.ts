/**
 * Standard UTM campaign-tracking parameters (`?utm_source=newsletter`).
 *
 * They're kept through What's on's canonical redirect, so a campaign link
 * still carries them after the redirect, but they are never part of the
 * filters, the canonical (SEO) URL or any link the app builds. Nothing reads
 * them yet: analytics come later.
 */
import type { RawSearchParams } from "./whats-on-filters";

/** Kept in this order, after the filter parameters. */
export const TRACKING_PARAMS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
] as const;

/** Longer values are dropped (a guard against silly URLs). */
const MAX_LENGTH = 200;

/**
 * The tracking parameters in a request, in `TRACKING_PARAMS` order: the
 * first value of each, if it's non-empty and at most 200 characters.
 * Anything else (repeats, empty or overlong values) is dropped.
 */
export function trackingParams(raw: RawSearchParams): [string, string][] {
  const kept: [string, string][] = [];
  for (const name of TRACKING_PARAMS) {
    const value = raw[name];
    const first = Array.isArray(value) ? value[0] : value;
    if (first && first.length <= MAX_LENGTH) kept.push([name, first]);
  }
  return kept;
}

/** `href` with the tracking parameters appended after its own. */
export function withTrackingParams(
  href: string,
  tracking: readonly [string, string][],
): string {
  if (tracking.length === 0) return href;
  const [path, query = ""] = href.split("?", 2);
  const params = new URLSearchParams(query);
  for (const [name, value] of tracking) params.append(name, value);
  return `${path}?${params.toString()}`;
}
