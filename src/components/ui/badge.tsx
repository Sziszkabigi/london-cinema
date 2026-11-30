import type { Badge as BadgeData } from "@/domain/display";

/**
 * A small label such as "IMAX" or "SUB".
 *
 * Sighted users see the short text; screen readers hear the full label
 * ("Subtitled") instead, so abbreviations are never read out letter by letter.
 * Formats use a subtle gold outline, accessibility badges a neutral one.
 */
export function Badge({ badge }: { badge: BadgeData }) {
  const tone =
    badge.kind === "format"
      ? "border-gold/40 text-gold"
      : "border-line text-muted";
  return (
    <span
      title={badge.label}
      className={`inline-flex items-center rounded border px-1.5 py-px text-[10px] leading-4 font-semibold tracking-wider uppercase ${tone}`}
    >
      <span aria-hidden>{badge.short}</span>
      <span className="sr-only">{badge.label}</span>
    </span>
  );
}
