import type { getDb } from "./client";

/** The shared Drizzle database. */
export type Db = ReturnType<typeof getDb>;

/** A transaction handed to `db.transaction(async (tx) => ...)`. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Anything that can run queries: the database or a transaction. Functions
 * that take an Executor can run inside a caller's transaction, which is how
 * dry runs work (do everything, then roll back).
 */
export type Executor = Db | Tx;
