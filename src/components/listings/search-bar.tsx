"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { SearchField } from "@/components/ui/search-field";
import {
  type ListingFilters,
  listingFiltersHref,
  parseListingFilters,
} from "@/domain/listing-filters";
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
  filters: ListingFilters;
  today: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = new FormData(event.currentTarget).get("q");
    // Re-validate through the same parser the server uses. A new search
    // starts again at page 1.
    const next = parseListingFilters(
      {
        ...toRaw(filters),
        q: typeof q === "string" ? q : undefined,
        page: undefined,
      },
      today,
    );
    startTransition(() => {
      router.push(listingFiltersHref(next, today), { scroll: false });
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
      <HiddenFilterInputs filters={filters} except={["q", "page"]} />
      <SearchField
        label="Search films or cinemas"
        placeholder="Search films or cinemas"
        defaultValue={filters.q}
        isPending={isPending}
      />
    </form>
  );
}
