/**
 * URL slugs ("alien-1979", "vue-islington"): lowercase letters and digits,
 * separated by single hyphens, at most 100 characters.
 *
 * Checking the shape before querying means junk URLs (/films/<script>) are
 * rejected straight away with a 404, without a database round trip.
 */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SLUG_MAX_LENGTH = 100;

export function isSlug(value: string | undefined): value is string {
  return (
    value !== undefined && value.length <= SLUG_MAX_LENGTH && SLUG.test(value)
  );
}
