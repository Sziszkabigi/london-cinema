# db

The database schema (Drizzle ORM) and the database client.

- `client.ts`: `getDb()` returns the shared Drizzle instance (one connection
  pool per process). Scripts must call `closeDb()` when finished.
- `check.ts`: `pnpm db:check` connects and prints the server details.
- `schema.ts` (Step 2c): table definitions.

**Rules**

- This is the only place that defines tables and creates database connections.
- Generated SQL migrations live in the top-level `drizzle/` folder.
