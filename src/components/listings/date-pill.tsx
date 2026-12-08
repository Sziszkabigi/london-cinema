import Link from "next/link";
import type { DayOption } from "@/domain/display";

/**
 * One day in the date selector: a plain link, gold when selected.
 *
 * Its accessible name starts with exactly what's visible ("Thu 3 Dec"),
 * then the full date for screen readers ("Thu 3 Dec, Thursday 3 December"),
 * so voice control users can say what they see (WCAG 2.5.3 Label in Name).
 */
export function DatePill({
  day,
  href,
  isSelected,
}: {
  day: DayOption;
  href: string;
  isSelected: boolean;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={isSelected ? "date" : undefined}
      // `.date-pill` in globals.css; gold when `aria-current`.
      className="date-pill"
    >
      <span className="text-sm font-semibold">{day.label}</span>{" "}
      <span className="text-xs">{day.dayMonth}</span>
      <span className="sr-only">, {day.fullLabel}</span>
    </Link>
  );
}
