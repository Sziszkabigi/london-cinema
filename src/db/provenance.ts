/**
 * Where rows came from (ADR 0003, decision 10): seed data and real data
 * never mix. Rows are identified positively, never inferred:
 * - screenings and venue mappings by `source = 'seed'`;
 * - venues and films by `origin = 'seed'` / `'ingest'`.
 */
import { eq, ne, sql } from "drizzle-orm";
import { SEED_SOURCE } from "@/domain/sources";
import { films, screenings, venueSources, venues } from "./schema";
import type { Executor } from "./types";

const count = sql<number>`count(*)::int`;

/** Every row positively identified as seed data. Ingest refuses unless 0. */
export async function countSeedRows(db: Executor): Promise<number> {
  const [[s], [m], [v], [f]] = await Promise.all([
    db
      .select({ n: count })
      .from(screenings)
      .where(eq(screenings.source, SEED_SOURCE)),
    db
      .select({ n: count })
      .from(venueSources)
      .where(eq(venueSources.source, SEED_SOURCE)),
    db.select({ n: count }).from(venues).where(eq(venues.origin, "seed")),
    db.select({ n: count }).from(films).where(eq(films.origin, "seed")),
  ]);
  return s.n + m.n + v.n + f.n;
}

/** Rows that came from real ingestion. The seed refuses unless 0. */
export async function countIngestedRows(db: Executor): Promise<number> {
  const [[s], [m], [v], [f]] = await Promise.all([
    db
      .select({ n: count })
      .from(screenings)
      .where(ne(screenings.source, SEED_SOURCE)),
    db
      .select({ n: count })
      .from(venueSources)
      .where(ne(venueSources.source, SEED_SOURCE)),
    db.select({ n: count }).from(venues).where(eq(venues.origin, "ingest")),
    db.select({ n: count }).from(films).where(eq(films.origin, "ingest")),
  ]);
  return s.n + m.n + v.n + f.n;
}
