/**
 * Zod schemas for Clusterflick's open datasets (ADR 0001, ADR 0003).
 *
 * Validation happens at the boundary, record by record, so one bad record
 * can't hide the rest of a venue's listings, and every rejection is counted
 * (a venue with any rejected record never deletes; see sync-plan.ts).
 *
 * Deliberate choices:
 * - **Licence boundary in the schema.** From `themoviedb` / `themoviedbs` we
 *   parse only `id` (allowed as a join key); from `overview` only `duration`
 *   and `classification`. Everything else is stripped by Zod during parsing,
 *   so TMDB-derived text never enters our pipeline.
 * - **Tolerant where the source may grow, strict where we depend on it.**
 *   Unknown extra keys are ignored. Format values are accepted as any
 *   non-empty string, and the transform maps the ones it knows, so a new
 *   format (e.g. "8mm") doesn't reject screenings. Times, titles and ids are
 *   strict.
 * - **Excluded categories are skipped before validation.** A quiz or comedy
 *   night with odd data isn't something we store, so it must not count as a
 *   rejection that blocks deletions.
 *
 * Reference: https://clusterflick.com/datasets/schema.json
 */
import { z } from "zod";

/** The only licence we accept. Anything else stops the run (ADR 0003). */
export const EXPECTED_LICENCE = "CC BY 4.0";

/** Categories we import (ADR 0003, decision 4). */
export const IMPORTED_CATEGORIES = [
  "movie",
  "multiple-movies",
  "shorts",
] as const;
export type ImportedCategory = (typeof IMPORTED_CATEGORIES)[number];

const isImportedCategory = (value: unknown): value is ImportedCategory =>
  typeof value === "string" &&
  (IMPORTED_CATEGORIES as readonly string[]).includes(value);

// ---------------------------------------------------------------------------
// latest.json and index.json
// ---------------------------------------------------------------------------

/** e.g. "20261201.073517" (UTC date and time of the release). */
export const releaseTagSchema = z
  .string()
  .regex(/^\d{8}\.\d{6}$/, "Expected a release tag like 20261201.073517");

const releasesSchema = z.object({
  data: z.object({ tag: releaseTagSchema }),
});

export const latestSchema = z.object({
  generatedAt: z.string(),
  releases: releasesSchema,
});

/**
 * The index lists 500+ venues. Only the venues we configure matter, so each
 * entry is validated separately (`parseIndexVenue`), and a malformed entry
 * for a venue we don't use can't fail the run.
 */
export const indexSchema = z.object({
  licence: z.literal(EXPECTED_LICENCE, {
    error: `Licence changed: expected "${EXPECTED_LICENCE}". Stopping: check the new terms before importing.`,
  }),
  licenceUrl: z.string(),
  terms: z.string(),
  generatedAt: z.string(),
  releases: releasesSchema,
  venues: z.record(z.string().min(1), z.unknown()),
});
export type ClusterflickIndex = z.infer<typeof indexSchema>;

/** Where a venue's file lives, relative to the site: no other hosts or paths. */
export const VENUE_DATA_PATH = /^\/datasets\/venues\/[A-Za-z0-9._-]+\.json$/;

export const indexVenueSchema = z.object({
  name: z.string().min(1),
  address: z.string().min(1),
  geo: z
    .object({
      lat: z.number().min(-90).max(90),
      lon: z.number().min(-180).max(180),
    })
    .nullish(),
  /** The venue's own website. */
  url: z.string().optional(),
  data: z.string().regex(VENUE_DATA_PATH),
});
export type IndexVenue = z.infer<typeof indexVenueSchema>;

/**
 * One venue's entry from the index: the venue, `missing` if it isn't in the
 * index, or `invalid` (with a reason) if its entry is malformed.
 */
export function parseIndexVenue(
  index: ClusterflickIndex,
  venueId: string,
):
  | { kind: "venue"; venue: IndexVenue }
  | { kind: "missing" }
  | { kind: "invalid"; reason: string } {
  if (!Object.hasOwn(index.venues, venueId)) return { kind: "missing" };
  const result = indexVenueSchema.safeParse(index.venues[venueId]);
  return result.success
    ? { kind: "venue", venue: result.data }
    : { kind: "invalid", reason: describeIssues(result.error) };
}

// ---------------------------------------------------------------------------
// venues/<id>.json
// ---------------------------------------------------------------------------

/** Only the TMDB id: titles, dates and summaries are stripped (licence). */
const tmdbRefSchema = z.object({ id: z.number().int().positive() });

/** An occasion is `true`, or an object with details we don't use. */
const occasionSchema = z
  .union([z.literal(true), z.record(z.string(), z.unknown())])
  .optional();

const optionalFlag = z.boolean().optional();
const optionalLabel = z.string().min(1).optional();

export const performanceSchema = z.object({
  /** Start time, UTC, in Unix milliseconds. */
  time: z.number().int().positive(),
  screen: z.string().min(1).optional(),
  notes: z.string(),
  /** Checked for a safe scheme in the transform (an unsafe URL only drops the link). */
  bookingUrl: z.string(),
  status: z.object({ soldOut: optionalFlag }),
  accessibility: z.object({
    audioDescription: optionalFlag,
    babyFriendly: optionalFlag,
    dogFriendly: optionalFlag,
    hardOfHearing: optionalFlag,
    relaxed: optionalFlag,
    subtitled: optionalFlag,
  }),
  format: z.object({
    source: optionalLabel,
    presentation: optionalLabel,
    dimension: optionalLabel,
  }),
  occasions: z.object({
    intro: occasionSchema,
    qAndA: occasionSchema,
    inConversation: occasionSchema,
    panel: occasionSchema,
    guestAppearance: occasionSchema,
    liveScore: occasionSchema,
    premiere: occasionSchema,
    preview: occasionSchema,
  }),
});
export type ClusterflickPerformance = z.infer<typeof performanceSchema>;

/** A showing without its performances, which are validated one by one. */
const showingSchema = z.object({
  showingId: z.string().min(1),
  title: z.string().min(1),
  url: z.string(),
  category: z.enum(IMPORTED_CATEGORIES),
  overview: z.object({
    /** Runtime in milliseconds. */
    duration: z.number().nonnegative().optional(),
    /** UK certificate, e.g. "12A". */
    classification: z.string().min(1).optional(),
  }),
  performances: z.array(z.unknown()).min(1),
  themoviedb: tmdbRefSchema.optional(),
  /** For double bills and similar: one id per film. */
  themoviedbs: z.array(tmdbRefSchema).optional(),
});

export type ClusterflickShowing = Omit<
  z.infer<typeof showingSchema>,
  "performances"
> & { performances: ClusterflickPerformance[] };

/** A record that failed validation. Reasons never include the data itself. */
export type Rejection = {
  showingId: string | null;
  /** Index of the performance within its showing, or null for the showing. */
  performance: number | null;
  reason: string;
};

export type VenueFile = {
  /** Valid showings in imported categories, each with its valid performances. */
  showings: ClusterflickShowing[];
  /** Showings in categories we don't import (never validated, never stored). */
  excludedShowings: number;
  rejections: Rejection[];
};

/**
 * Validates a venue file record by record. Fails as a whole only if the file
 * isn't a JSON array; otherwise returns what's valid plus every rejection.
 */
export function parseVenueFile(
  json: unknown,
): { ok: true; file: VenueFile } | { ok: false; error: string } {
  if (!Array.isArray(json)) {
    return { ok: false, error: "Venue file is not a JSON array" };
  }

  const file: VenueFile = { showings: [], excludedShowings: 0, rejections: [] };

  for (const raw of json as unknown[]) {
    const category = isRecord(raw) ? raw.category : undefined;
    // A present, well-formed category we don't import: skip, no validation.
    if (typeof category === "string" && !isImportedCategory(category)) {
      file.excludedShowings += 1;
      continue;
    }

    const showingId =
      isRecord(raw) && typeof raw.showingId === "string" ? raw.showingId : null;

    const showing = showingSchema.safeParse(raw);
    if (!showing.success) {
      file.rejections.push({
        showingId,
        performance: null,
        reason: describeIssues(showing.error),
      });
      continue;
    }

    const performances: ClusterflickPerformance[] = [];
    showing.data.performances.forEach((rawPerformance, i) => {
      const performance = performanceSchema.safeParse(rawPerformance);
      if (performance.success) {
        performances.push(performance.data);
      } else {
        file.rejections.push({
          showingId,
          performance: i,
          reason: describeIssues(performance.error),
        });
      }
    });

    if (performances.length > 0) {
      file.showings.push({ ...showing.data, performances });
    }
  }

  return { ok: true, file };
}

// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * A short, readable summary of validation issues: paths and messages only,
 * never the rejected values (which could be large or untrusted).
 */
export function describeIssues(error: z.ZodError): string {
  const text = error.issues
    .slice(0, 3)
    .map((issue) => {
      const path = issue.path.join(".");
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join("; ");
  const more =
    error.issues.length > 3 ? ` (+${error.issues.length - 3} more)` : "";
  return (text + more).slice(0, 300);
}
