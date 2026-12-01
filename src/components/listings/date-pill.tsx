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
      className={`flex min-w-[4.75rem] flex-col items-center rounded-md border px-3 py-2 transition-colors ${
        isSelected
          ? "border-gold text-gold"
          : "border-line text-muted hover:border-foreground/30 hover:text-foreground"
      }`}
    >
      <span className="text-sm font-semibold">{day.label}</span>{" "}
      <span className="text-xs">{day.dayMonth}</span>
      <span className="sr-only">, {day.fullLabel}</span>
    </Link>
  );
}
