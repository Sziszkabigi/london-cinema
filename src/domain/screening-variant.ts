/**
 * A screening's variant: what makes two screenings of the same film at the
 * same venue and time different choices for a user (ADR 0003, decision 5).
 *
 * It's part of a screening's identity (`source_ref`), so it must only use
 * stable, meaningful properties:
 * - formats (e.g. "imax", "3d", "35mm"), sorted, so their order never matters;
 * - accessibility flags, in a fixed order.
 *
 * Never: the screen name, booking URL, availability (sold out) or notes. All
 * of these can change between releases without it being a different
 * screening.
 *
 * Examples: "standard", "imax", "3d-4dx", "standard+ad", "35mm+subtitled".
 */

export type VariantInput = {
  formats: readonly string[];
  audioDescribed: boolean;
  subtitled: boolean;
  hardOfHearing: boolean;
  relaxed: boolean;
  babyFriendly: boolean;
};

/** Accessibility flags and their short codes, in their fixed order. */
const ACCESSIBILITY_CODES = [
  ["audioDescribed", "ad"],
  ["subtitled", "subtitled"],
  ["hardOfHearing", "hoh"],
  ["relaxed", "relaxed"],
  ["babyFriendly", "baby"],
] as const;

export function screeningVariant(screening: VariantInput): string {
  const formats = [
    ...new Set(screening.formats.map((f) => f.trim().toLowerCase())),
  ]
    .filter(Boolean)
    .sort();
  const base = formats.length > 0 ? formats.join("-") : "standard";
  const access = ACCESSIBILITY_CODES.filter(([flag]) => screening[flag]).map(
    ([, code]) => `+${code}`,
  );
  return base + access.join("");
}
