// Database tests run query modules outside Next.js. "server-only" throws when
// imported outside a React Server environment, so it's aliased to this empty
// module in vitest.db.config.mts only.
export {};
