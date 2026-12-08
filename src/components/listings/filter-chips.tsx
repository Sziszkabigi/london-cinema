import Link from "next/link";
import { CloseIcon } from "@/components/ui/icons";
import type { FilterChip } from "@/domain/listing-links";

/**
 * Active selections as removable chips: plain links (built by
 * `filterChips` in listing-links.ts), so they work with or without
 * JavaScript. Screen readers hear "Remove North".
 */
export function FilterChipList({
  chips,
  label,
}: {
  chips: readonly FilterChip[];
  /** The list's accessible name, e.g. "Selected areas and cinemas". */
  label: string;
}) {
  if (chips.length === 0) return null;
  return (
    <ul aria-label={label} className="flex flex-wrap gap-2">
      {chips.map((chip) => (
        <li key={chip.key}>
          <Link href={chip.href} scroll={false} className="chip">
            <span className="sr-only">Remove </span>
            {chip.label}
            <CloseIcon />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * Chips plus a "Show all" link that clears them, for pages without filter
 * controls (film and cinema pages). Nothing is rendered without chips.
 */
export function ActiveFilters({
  chips,
  label,
  clearHref,
}: {
  chips: readonly FilterChip[];
  label: string;
  clearHref: string;
}) {
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <FilterChipList chips={chips} label={label} />
      <Link
        href={clearHref}
        scroll={false}
        className="text-sm whitespace-nowrap text-muted underline decoration-line underline-offset-4 transition-colors hover:text-gold"
      >
        Show all
      </Link>
    </div>
  );
}
