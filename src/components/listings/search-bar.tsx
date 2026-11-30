"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { SearchIcon } from "@/components/ui/icons";
import {
  parseWhatsOnFilters,
  whatsOnHref,
  type WhatsOnFilters,
} from "@/domain/whats-on-filters";
import { HiddenFilterInputs, toRaw } from "./hidden-filter-inputs";

/**
 * Search films or cinemas.
 *
 * Progressive enhancement: this is a real GET form, with hidden inputs that
 * carry the other filters, so it works without JavaScript. With JavaScript,
 * submitting navigates client-side to the clean, canonical URL instead.
 * Search applies on Enter or the button, not on every keystroke.
 */
export function SearchBar({
  filters,
  today,
}: {
  filters: WhatsOnFilters;
  today: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = new FormData(event.currentTarget).get("q");
    // Re-validate through the same parser the server uses.
    const next = parseWhatsOnFilters(
      { ...toRaw(filters), q: typeof q === "string" ? q : undefined },
      today,
    );
    startTransition(() => {
      router.push(whatsOnHref(next, today), { scroll: false });
    });
  }

  return (
    <form
      role="search"
      method="get"
      action="/"
      onSubmit={onSubmit}
      aria-busy={isPending}
      className="flex gap-2"
    >
      <HiddenFilterInputs filters={filters} except={["q"]} />
      <label htmlFor="search" className="sr-only">
        Search films or cinemas
      </label>
      <div className="relative flex-1">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <input
          id="search"
          // Remount when the URL's search changes (e.g. "Clear filters"),
          // so the box always shows the active search.
          key={filters.q ?? ""}
          type="search"
          name="q"
          defaultValue={filters.q}
          placeholder="Search films or cinemas"
          maxLength={100}
          autoComplete="off"
          className="h-11 w-full rounded-md border border-line bg-surface pr-3 pl-9 text-sm text-foreground placeholder:text-muted focus:border-gold/60 focus:outline-none"
        />
      </div>
      <button
        type="submit"
        className="h-11 rounded-md bg-gold px-4 text-sm font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-60"
        disabled={isPending}
      >
        Search
      </button>
    </form>
  );
}
