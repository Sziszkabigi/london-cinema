import Link from "next/link";
import type { DayOption } from "@/domain/display";

/** One day in the date selector: a plain link, gold when selected. */
export function DatePill({
  day,
  href,
  isSelected,
}: {
  day: DayOption;
  href: string;
  isSelected: boolean;
}) {
  const relative = day.label === "Today" || day.label === "Tomorrow";
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={isSelected ? "date" : undefined}
      aria-label={relative ? `${day.label}, ${day.fullLabel}` : day.fullLabel}
      className={`flex min-w-[4.75rem] flex-col items-center rounded-md border px-3 py-2 transition-colors ${
        isSelected
          ? "border-gold text-gold"
          : "border-line text-muted hover:border-foreground/30 hover:text-foreground"
      }`}
    >
      <span className="text-sm font-semibold">{day.label}</span>
      <span className="text-xs">{day.dayMonth}</span>
    </Link>
  );
}
