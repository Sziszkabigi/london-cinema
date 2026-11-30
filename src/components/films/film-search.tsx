"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { SearchField } from "@/components/ui/search-field";
import { parseSearch } from "@/domain/whats-on-filters";

/**
 * Search the Films page by title. A real GET form to /films (works without
 * JavaScript). With JavaScript it navigates client-side to a clean URL:
 * /films?q=… or just /films when the search is empty.
 */
export function FilmSearch({ q }: { q?: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <form
      role="search"
      method="get"
      action="/films"
      aria-busy={isPending}
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const value = new FormData(event.currentTarget).get("q");
        const text = parseSearch(typeof value === "string" ? value : undefined);
        const href = text
          ? `/films?${new URLSearchParams({ q: text })}`
          : "/films";
        startTransition(() => {
          router.push(href, { scroll: false });
        });
      }}
    >
      <SearchField
        label="Search films by title"
        placeholder="Search films by title"
        defaultValue={q}
        isPending={isPending}
      />
    </form>
  );
}
