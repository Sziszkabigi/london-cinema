/**
 * Source names used in `source` columns.
 *
 * `seed` marks the development seed (`pnpm db:seed`). It can never reach
 * production: the seed refuses non-local databases, and seed and ingested
 * data refuse to mix (ADR 0003, decision 10).
 */
export const SEED_SOURCE = "seed";
