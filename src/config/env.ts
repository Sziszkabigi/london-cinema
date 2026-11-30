import { z } from "zod";

/**
 * Server-side environment variables, validated with Zod.
 *
 * Code should read settings through `getServerEnv()` instead of reading
 * `process.env` directly, so a missing or malformed variable fails early with a
 * clear message rather than causing confusing errors later.
 *
 * Variables are added here as each phase needs them (see `.env.example`).
 */
const serverEnvSchema = z.object({
  DATABASE_URL: z.url({
    protocol: /^postgres(ql)?$/,
    error: "must be a postgres:// or postgresql:// connection URL",
  }),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/**
 * Validates a set of environment variables. This is a pure function: it takes
 * the variables as input rather than reading `process.env`, so it's easy to
 * test.
 *
 * Throws if anything is missing or invalid. The error names the variable but
 * never includes its value, because connection URLs contain passwords.
 */
export function parseServerEnv(
  source: Record<string, string | undefined>,
): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    throw new Error(
      `Invalid environment variables:\n${z.prettifyError(result.error)}\n` +
        "Check your .env.local file (see .env.example).",
    );
  }
  return result.data;
}

let cached: ServerEnv | undefined;

/** The validated environment, read from `process.env` on first use. */
export function getServerEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}
