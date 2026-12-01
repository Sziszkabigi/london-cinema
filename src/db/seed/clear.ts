/**
 * Removes development seed data (ADR 0003, decision 10).
 *
 * Only rows positively identified as seed data are deleted:
 * 1. screenings with `source = 'seed'`;
 * 2. venue mappings with `source = 'seed'`;
 * 3. films with `origin = 'seed'` that no non-seed screening uses;
 * 4. venues with `origin = 'seed'` that no non-seed screening or mapping uses.
 *
 * Never: a real (`origin = 'ingest'`) film or venue, whether or not it has
 * screenings or is still configured; and never a seed film or venue that
 * real data still refers to (those are kept and reported).
 *
 * Everything happens in one transaction. The plan is counted first; when
 * applying, each delete must remove exactly the planned number of rows, or
 * the whole transaction is rolled back.
 */
import { and, eq, inArray, not, sql } from "drizzle-orm";
import { SEED_SOURCE } from "@/domain/sources";
import { films, screenings, venueSources, venues } from "../schema";
import type { Executor, Tx } from "../types";

export type SeedClearReport = {
  screenings: number;
  venueMappings: number;
  films: number;
  venues: number;
  /** Seed rows kept because non-seed data refers to them. */
  keptFilms: string[];
  keptVenues: string[];
  applied: boolean;
};

/**
 * Correlated "is this row used by real data?" conditions. They must stay in
 * WHERE clauses: there Drizzle writes fully qualified column names
 * ("screenings"."venue_id" = "venues"."id"). In a select list it writes bare
 * names ("venue_id" = "id"), which inside a subquery would silently refer to
 * the subquery's own table.
 */
const filmUsedByRealData = sql`exists (select 1 from ${screenings} where ${screenings.filmId} = ${films.id} and ${screenings.source} <> ${SEED_SOURCE})`;
const venueUsedByRealData = sql`(
  exists (select 1 from ${screenings} where ${screenings.venueId} = ${venues.id} and ${screenings.source} <> ${SEED_SOURCE})
  or exists (select 1 from ${venueSources} where ${venueSources.venueId} = ${venues.id} and ${venueSources.source} <> ${SEED_SOURCE})
)`;

export async function clearSeedData(
  db: Executor,
  { apply }: { apply: boolean },
): Promise<SeedClearReport> {
  return db.transaction(async (tx) => {
    const plan = await planSeedClear(tx);
    if (!apply) return { ...plan.report, applied: false };

    const removed = {
      screenings: await tx
        .delete(screenings)
        .where(eq(screenings.source, SEED_SOURCE))
        .returning({ id: screenings.id }),
      venueMappings: await tx
        .delete(venueSources)
        .where(eq(venueSources.source, SEED_SOURCE))
        .returning({ id: venueSources.id }),
      films: plan.filmIds.length
        ? await tx
            .delete(films)
            .where(
              and(inArray(films.id, plan.filmIds), eq(films.origin, "seed")),
            )
            .returning({ id: films.id })
        : [],
      venues: plan.venueIds.length
        ? await tx
            .delete(venues)
            .where(
              and(inArray(venues.id, plan.venueIds), eq(venues.origin, "seed")),
            )
            .returning({ id: venues.id })
        : [],
    };
    for (const key of [
      "screenings",
      "venueMappings",
      "films",
      "venues",
    ] as const) {
      if (removed[key].length !== plan.report[key]) {
        throw new Error(
          `Seed clear aborted: expected to delete ${plan.report[key]} ${key}, would delete ${removed[key].length}. Nothing was changed.`,
        );
      }
    }
    return { ...plan.report, applied: true };
  });
}

async function planSeedClear(tx: Tx) {
  const count = sql<number>`count(*)::int`;
  const [[s], [m]] = await Promise.all([
    tx
      .select({ n: count })
      .from(screenings)
      .where(eq(screenings.source, SEED_SOURCE)),
    tx
      .select({ n: count })
      .from(venueSources)
      .where(eq(venueSources.source, SEED_SOURCE)),
  ]);

  const isSeedFilm = eq(films.origin, "seed");
  const isSeedVenue = eq(venues.origin, "seed");
  const [deletableFilms, keptFilms, deletableVenues, keptVenues] =
    await Promise.all([
      tx
        .select({ id: films.id })
        .from(films)
        .where(and(isSeedFilm, not(filmUsedByRealData))),
      tx
        .select({ slug: films.slug })
        .from(films)
        .where(and(isSeedFilm, filmUsedByRealData)),
      tx
        .select({ id: venues.id })
        .from(venues)
        .where(and(isSeedVenue, not(venueUsedByRealData))),
      tx
        .select({ slug: venues.slug })
        .from(venues)
        .where(and(isSeedVenue, venueUsedByRealData)),
    ]);

  const filmIds = deletableFilms.map((f) => f.id);
  const venueIds = deletableVenues.map((v) => v.id);
  return {
    filmIds,
    venueIds,
    report: {
      screenings: s.n,
      venueMappings: m.n,
      films: filmIds.length,
      venues: venueIds.length,
      keptFilms: keptFilms.map((f) => f.slug).sort(),
      keptVenues: keptVenues.map((v) => v.slug).sort(),
    },
  };
}
