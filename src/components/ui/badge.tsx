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
  // `.badge` and its tones are component styles in globals.css (repeated
  // hundreds of times per page).
  return (
    <span
      title={badge.label}
      className={`badge ${badge.kind === "format" ? "badge-format" : "badge-plain"}`}
    >
      {badge.short}
      {badgeExpansion(badge) && (
        <span className="sr-only">{badgeExpansion(badge)}</span>
      )}
    </span>
  );
}
