// Runs in each test worker before any test file is imported: point the app's
// database client (src/db/client.ts) at the guarded test database.
import { resolveTestDatabaseUrl } from "./test-env";

process.env.DATABASE_URL = resolveTestDatabaseUrl();
