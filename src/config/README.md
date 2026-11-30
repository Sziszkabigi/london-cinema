# config

App configuration.

- `env.ts` (planned): reads environment variables and validates them with Zod
  at startup, so a missing or invalid variable fails immediately with a clear
  message. Other code imports settings from here instead of reading
  `process.env` directly.
- `venues.ts` (planned): which venues we include (the five chains first).
