# config

App configuration.

- `env.ts`: validates environment variables with Zod, so a missing or invalid
  variable fails immediately with a clear message (never showing the value).
  Use `getServerEnv()` instead of reading `process.env` directly. Add new
  variables to its schema and to `.env.example`.
- `venues.ts` (planned): which venues we include (the five chains first).
