/**
 * Database writes for ingestion (ADR 0002 and ADR 0003). The decisions are
 * made by pure, tested functions (sync-plan.ts, film-identity.ts, the
 * transform); this module only applies them.
 */
import {
  and,
  eq,
  gte,
  inArray,
  lte,
  ne,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import { films, screenings, venueSources, venues } from "@/db/schema";
import type { VenueConfig } from "@/config/venue-config";
import type { FilmPlan } from "./film-identity";
import type { Executor } from "@/db/types";
import {
  isCompleteSync,
  type VenueOutcome,
  type VenueStatePatch,
} from "./sync-plan";
import type { IndexVenue } from "./sources/clusterflick/schema";
import type { IncomingScreening } from "./sources/clusterflick/transform";

/** ADR 0002's safety guard: incoming must be ≥ 50% of what's stored. */
export const DELETION_GUARD_RATIO = 0.5;

const CHUNK = 500;
const chunks = <T>(items: readonly T[]): T[][] =>
  Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, i) =>
    items.slice(i * CHUNK, (i + 1) * CHUNK),
  );

/**
 * Creates or updates a configured venue (config: name, chain, region,
 * neighbourhood; source index: address, coordinates, website) and its
 * mapping. Returns the venue and mapping ids.
 */
export async function upsertVenue(
  db: Executor,
  {
    config,
    indexVenue,
    source,
    sourceRef,
  }: {
    config: VenueConfig;
    indexVenue: IndexVenue;
    source: string;
    sourceRef: string;
  },
): Promise<{ venueId: number; venueSourceId: number }> {
  const details = {
    name: config.name,
    chain: config.chain,
    area: config.region,
    neighbourhood: config.neighbourhood,
    address: indexVenue.address.replace(/,\s*UK$/i, ""),
    latitude: indexVenue.geo?.lat ?? null,
    longitude: indexVenue.geo?.lon ?? null,
    websiteUrl: safeHttpUrl(indexVenue.url),
  };
  const [venue] = await db
    .insert(venues)
    .values({ slug: config.slug, origin: "ingest", ...details })
    .onConflictDoUpdate({
      target: venues.slug,
      set: { ...details, updatedAt: new Date() },
    })
    .returning({ id: venues.id });

  await db
    .insert(venueSources)
    .values({ venueId: venue.id, source, sourceRef })
    .onConflictDoNothing();
  const [mapping] = await db
    .select({ id: venueSources.id, venueId: venueSources.venueId })
    .from(venueSources)
    .where(
      and(
        eq(venueSources.source, source),
        eq(venueSources.sourceRef, sourceRef),
      ),
    );
  if (mapping.venueId !== venue.id) {
    // A source id must map to exactly one of our venues (ADR 0002).
    throw new Error(
      `${source} venue ${sourceRef} is already mapped to another venue`,
    );
  }
  return { venueId: venue.id, venueSourceId: mapping.id };
}

/**
 * Applies a film plan in one transaction and returns the film id for every
 * identity key the run needs. Slugs are only ever written for new films.
 */
export async function applyFilmPlan(
  db: Executor,
  plan: FilmPlan,
  identityKeys: readonly string[],
  /** When the source last reported these films (the run's start). */
  seenAt: Date,
): Promise<Map<string, number>> {
  const now = seenAt;
  await db.transaction(async (tx) => {
    // Re-keys first, so their new identity keys exist before anything else.
    for (const a of plan.adopt) {
      await tx
        .update(films)
        .set({
          identityKey: a.identityKey,
          tmdbId: a.tmdbId,
          title: a.title,
          runtimeMinutes: a.runtimeMinutes,
          certificate: a.certificate,
          lastSeenAt: seenAt,
          updatedAt: now,
        })
        .where(eq(films.id, a.id));
    }
    for (const u of plan.update) {
      await tx
        .update(films)
        .set({
          title: u.title,
          runtimeMinutes: u.runtimeMinutes,
          certificate: u.certificate,
          componentTmdbIds: u.componentTmdbIds,
          lastSeenAt: seenAt,
          updatedAt: now,
        })
        .where(eq(films.id, u.id));
    }
    for (const batch of chunks(plan.create)) {
      await tx.insert(films).values(
        batch.map((c) => ({
          ...c,
          origin: "ingest" as const,
          lastSeenAt: seenAt,
        })),
      );
    }
  });

  const ids = new Map<string, number>();
  for (const batch of chunks(identityKeys)) {
    const rows = await db
      .select({ id: films.id, identityKey: films.identityKey })
      .from(films)
      .where(inArray(films.identityKey, batch));
    for (const row of rows) ids.set(row.identityKey, row.id);
  }
  return ids;
}

/**
 * Syncs one venue's screenings in one transaction (ADR 0002, ADR 0003
 * decision 8): upsert everything incoming, then delete within the incoming
 * range only if the sync is complete. Also records the venue's sync state.
 */
export async function syncVenueScreenings(
  db: Executor,
  {
    venueId,
    venueSourceId,
    source,
    incoming,
    rejected,
    filmIds,
    releaseTag,
    runStartedAt,
    now,
    statePatch,
    acceptShrink,
  }: {
    venueId: number;
    venueSourceId: number;
    source: string;
    incoming: readonly IncomingScreening[];
    /** Records that failed validation in this venue's file. */
    rejected: number;
    filmIds: ReadonlyMap<string, number>;
    releaseTag: string;
    /** Every row upserted in this run gets this `last_seen_at` (monitoring). */
    runStartedAt: Date;
    now: Date;
    statePatch: (
      outcome: VenueOutcome,
      tag: string,
      at: Date,
    ) => VenueStatePatch;
    /**
     * A reviewed `--accept-shrink` override for this venue (ADR 0003,
     * decision 14): the 50% guard is treated as passed. Every other
     * completeness rule still applies. With `expectDeletions`, any other
     * number of deletions rolls the whole venue back.
     */
    acceptShrink?: { expectDeletions: number | null };
  },
): Promise<{
  outcome: VenueOutcome;
  upserted: number;
  deleted: number;
  /** Future screenings stored in the incoming range before the sync. */
  stored: number;
}> {
  return db.transaction(async (tx) => {
    const latest = incoming.reduce<Date | null>(
      (max, s) => (max === null || s.startsAt > max ? s.startsAt : max),
      null,
    );

    // The guard compares with what's stored for the same range.
    const range = and(
      eq(screenings.venueId, venueId),
      gte(screenings.startsAt, now),
      latest ? lte(screenings.startsAt, latest) : undefined,
    );
    const [{ stored }] = await tx
      .select({ stored: sql<number>`count(*)::int` })
      .from(screenings)
      .where(range);
    const guardPassed =
      incoming.length > 0 && incoming.length >= stored * DELETION_GUARD_RATIO;
    // The override never accepts an empty file.
    const deletionGuardPassed =
      guardPassed || (acceptShrink !== undefined && incoming.length > 0);

    for (const batch of chunks(incoming)) {
      await tx
        .insert(screenings)
        .values(
          batch.map((s) => {
            const filmId = filmIds.get(s.film.identityKey);
            if (filmId === undefined) {
              throw new Error(`No film for ${s.film.identityKey}`);
            }
            return {
              venueId,
              filmId,
              source,
              sourceRef: s.sourceRef,
              startsAt: s.startsAt,
              runtimeMinutes: s.runtimeMinutes,
              screen: s.screen,
              bookingUrl: s.bookingUrl,
              soldOut: s.soldOut,
              formats: s.formats,
              subtitled: s.subtitled,
              audioDescribed: s.audioDescribed,
              hardOfHearing: s.hardOfHearing,
              relaxed: s.relaxed,
              babyFriendly: s.babyFriendly,
              notes: s.notes,
              occasions: s.occasions,
              lastSeenAt: runStartedAt,
            };
          }),
        )
        .onConflictDoUpdate({
          target: [screenings.source, screenings.sourceRef],
          set: {
            venueId: sql`excluded.venue_id`,
            filmId: sql`excluded.film_id`,
            startsAt: sql`excluded.starts_at`,
            runtimeMinutes: sql`excluded.runtime_minutes`,
            screen: sql`excluded.screen`,
            bookingUrl: sql`excluded.booking_url`,
            soldOut: sql`excluded.sold_out`,
            formats: sql`excluded.formats`,
            subtitled: sql`excluded.subtitled`,
            audioDescribed: sql`excluded.audio_described`,
            hardOfHearing: sql`excluded.hard_of_hearing`,
            relaxed: sql`excluded.relaxed`,
            babyFriendly: sql`excluded.baby_friendly`,
            notes: sql`excluded.notes`,
            occasions: sql`excluded.occasions`,
            lastSeenAt: sql`excluded.last_seen_at`,
            updatedAt: runStartedAt,
          },
        });
    }

    const outcome: VenueOutcome = {
      kind: "processed",
      accepted: incoming.length,
      rejected,
      deletionGuardPassed,
    };

    let deleted = 0;
    if (isCompleteSync(outcome) && latest) {
      // Within the incoming range only: future screenings at this venue that
      // aren't in this run's incoming set, or that belong to another source
      // (e.g. after the venue switched sources). Never past ones, never
      // beyond the range. Compared by identity, not by `last_seen_at`, so it
      // can't depend on clocks.
      const removed = await tx
        .delete(screenings)
        .where(
          and(
            range,
            or(
              ne(screenings.source, source),
              notInArray(
                screenings.sourceRef,
                incoming.map((s) => s.sourceRef),
              ),
            ),
          ),
        )
        .returning({ id: screenings.id });
      deleted = removed.length;
    }
    if (
      acceptShrink?.expectDeletions !== undefined &&
      acceptShrink.expectDeletions !== null &&
      deleted !== acceptShrink.expectDeletions
    ) {
      throw new Error(
        `--accept-shrink: expected ${acceptShrink.expectDeletions} deletions but this run would delete ${deleted}; nothing was changed. Review again with --dry-run.`,
      );
    }

    await writeVenueState(
      tx,
      venueSourceId,
      statePatch(outcome, releaseTag, now),
    );
    return { outcome, upserted: incoming.length, deleted, stored };
  });
}

export async function writeVenueState(
  db: Executor,
  venueSourceId: number,
  patch: VenueStatePatch,
): Promise<void> {
  await db
    .update(venueSources)
    .set(patch)
    .where(eq(venueSources.id, venueSourceId));
}

function safeHttpUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.href
      : null;
  } catch {
    return null;
  }
}
