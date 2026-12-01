import { badgeExpansion, type Badge as BadgeData } from "@/domain/display";

/**
 * A small label such as "IMAX" or "SUB".
 *
 * The visible short text is part of the accessible text, so a booking link's
 * name contains exactly what's on screen (WCAG 2.5.3 Label in Name; voice
 * control users can say "click 13:00 SUB"). Screen readers also hear the
 * meaning: "SUB (Subtitled)", "Relaxed screening".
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
      {badge.short}
      {badgeExpansion(badge) && (
        <span className="sr-only">{badgeExpansion(badge)}</span>
      )}
    </span>
  );
}
