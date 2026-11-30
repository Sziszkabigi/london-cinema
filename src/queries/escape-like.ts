/**
 * Escapes text for use inside a SQL LIKE/ILIKE pattern, so that the wildcard
 * characters `%` and `_` (and the escape character `\`) are matched literally.
 *
 * Not a security measure: Drizzle always sends values as query parameters, so
 * there's no SQL injection. It's about correct results: without escaping, a
 * search for "100%" would match everything starting with "100".
 *
 * PostgreSQL's default LIKE escape character is the backslash.
 */
export function escapeLikePattern(text: string): string {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}
