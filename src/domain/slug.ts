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

/**
 * Turns a title into a slug: "Kill Bill: Vol. 1" → "kill-bill-vol-1",
 * "Amélie" → "amelie", "King's Cross" → "kings-cross". Returns "" when
 * nothing usable is left (callers then supply a fallback). Cut at a hyphen
 * so that room remains for a suffix such as "-348" or "-2".
 */
export function slugify(text: string, maxLength = 80): string {
  const slug = text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "") // accents: "é" → "e"
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "") // "king's" → "kings", not "king-s"
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length <= maxLength) return slug;
  const cut = slug.slice(0, maxLength);
  const lastHyphen = cut.lastIndexOf("-");
  return (lastHyphen > 0 ? cut.slice(0, lastHyphen) : cut).replace(/-+$/, "");
}
