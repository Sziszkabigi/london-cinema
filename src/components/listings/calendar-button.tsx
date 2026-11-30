"use client";

import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { CalendarIcon } from "@/components/ui/icons";
import { whatsOnHref, type WhatsOnFilters } from "@/domain/whats-on-filters";

/**
 * "More dates": opens the browser's native date picker, limited to the
 * selectable range. Native pickers are accessible, localised and familiar,
 * with no date-picker library needed.
 *
 * The date input itself is visually hidden; the button opens it with
 * showPicker(), and focuses it as a fallback for browsers without showPicker.
 */
export function CalendarButton({
  filters,
  today,
  min,
  max,
}: {
  filters: WhatsOnFilters;
  today: string;
  min: string;
  max: string;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [, startTransition] = useTransition();

  function openPicker() {
    const input = inputRef.current;
    if (!input) return;
    try {
      input.showPicker();
    } catch {
      input.focus();
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={openPicker}
        className="flex h-full min-h-[3.25rem] items-center gap-2 rounded-md border border-line px-3 text-sm font-medium text-muted transition-colors hover:border-foreground/30 hover:text-foreground"
      >
        <CalendarIcon />
        More dates
      </button>
      <input
        ref={inputRef}
        type="date"
        aria-label="Choose another date"
        min={min}
        max={max}
        value={filters.date}
        onChange={(event) => {
          const date = event.target.value;
          if (!date) return;
          startTransition(() => {
            router.push(whatsOnHref({ ...filters, date }, today), {
              scroll: false,
            });
          });
        }}
        // Visually hidden but still in the page, so showPicker() can anchor
        // the picker to the button's position.
        className="pointer-events-none absolute inset-0 opacity-0"
        tabIndex={-1}
      />
    </div>
  );
}
