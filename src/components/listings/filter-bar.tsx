"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { ChevronDownIcon, FilterIcon } from "@/components/ui/icons";
import { TIME_OF_DAY_LABELS, TIMES_OF_DAY } from "@/domain/time-of-day";
import {
  activeFilterCount,
  clearAllFilters,
  hasActiveListingFilters,
  type ListingFilterOptions,
  type ListingFilters,
  listingFiltersHref,
  parseListingFilters,
} from "@/domain/listing-filters";
import type { RawSearchParams } from "@/domain/whats-on-filters";
import { HiddenFilterInputs, toRaw } from "./hidden-filter-inputs";

/**
 * Cinema, area, format and time-of-day filters.
 *
 * Interim until Stage 4 (multi-select controls): each dropdown selects one
 * value. When a URL already selects several areas or cinemas, the dropdown
 * shows "2 areas" and keeps them; changing another dropdown only changes
 * that filter.
 *
 * - With JavaScript: each dropdown applies as soon as it changes (client-side
 *   navigation to the canonical URL, without scrolling to the top).
 * - Without JavaScript: a plain GET form with an "Apply" button.
 * - Mobile: with JavaScript, the dropdowns sit behind a "Filters" toggle
 *   showing how many are active. Without JavaScript the toggle is hidden and
 *   the dropdowns are always shown (see `data-collapsible` in globals.css).
 *   From md up they're always visible in one row.
 */
/** The form fields this bar edits (URL parameter names). */
const FIELDS: string[] = ["area", "cinema", "format", "time"];

/** The value of the "2 areas" option: keep the current selection. */
const SEVERAL = "__several__";

export function FilterBar({
  filters,
  today,
  options,
}: {
  filters: ListingFilters;
  today: string;
  options: ListingFilterOptions;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();

  const activeCount = activeFilterCount(filters);

  /**
   * Starts from the current filters, applies the changed dropdown (or, on
   * submit, every dropdown), and re-validates with the same parser the
   * server uses. Any change starts again at page 1.
   */
  function apply(form: HTMLFormElement, changed?: string) {
    const data = new FormData(form);
    const raw: RawSearchParams = { ...toRaw(filters), page: undefined };
    for (const field of changed ? [changed] : FIELDS) {
      if (!FIELDS.includes(field)) continue;
      const value = data.get(field);
      if (value === SEVERAL) continue; // "2 areas": keep the selection
      raw[field] = typeof value === "string" && value ? value : undefined;
    }
    const next = parseListingFilters(raw, today);
    startTransition(() => {
      router.push(listingFiltersHref(next, today), { scroll: false });
    });
  }

  return (
    <form
      method="get"
      action="/"
      aria-label="Filter screenings"
      aria-busy={isPending}
      onSubmit={(event) => {
        event.preventDefault();
        apply(event.currentTarget);
      }}
      onChange={(event) =>
        apply(
          event.currentTarget,
          (event.target as Element).getAttribute("name") ?? undefined,
        )
      }
      className="space-y-3"
    >
      {/* Without JavaScript, several selected areas or cinemas travel as
          hidden inputs (their dropdown can only hold one value). */}
      <HiddenFilterInputs
        filters={filters}
        except={[
          "format",
          "time",
          "page",
          ...(filters.areas.length > 1 ? [] : (["areas"] as const)),
          ...(filters.cinemas.length > 1 ? [] : (["cinemas"] as const)),
        ]}
      />

      <div className="flex items-center justify-between gap-3 md:hidden">
        <button
          type="button"
          data-requires-js
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => setIsOpen((open) => !open)}
          className={`inline-flex h-10 items-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors ${
            activeCount > 0
              ? "border-gold/60 text-gold"
              : "border-line text-foreground"
          }`}
        >
          <FilterIcon />
          Filters
          {activeCount > 0 && <span>({activeCount})</span>}
          <ChevronDownIcon
            className={`size-4 transition-transform ${isOpen ? "rotate-180" : ""}`}
          />
        </button>
        <ClearFilters filters={filters} today={today} />
      </div>

      <div
        id={panelId}
        data-collapsible
        data-open={isOpen ? "" : undefined}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4"
      >
        <Select
          label="Cinema"
          name="cinema"
          value={filters.cinemas.length === 1 ? filters.cinemas[0] : undefined}
          several={
            filters.cinemas.length > 1
              ? `${filters.cinemas.length} cinemas`
              : undefined
          }
          allLabel="All cinemas"
          options={options.cinemas
            .filter((c) => c.hasScreenings || filters.cinemas.includes(c.slug))
            .map((c) => ({
              value: c.slug,
              label: c.name,
            }))}
        />
        <Select
          label="Area"
          name="area"
          value={filters.areas.length === 1 ? filters.areas[0] : undefined}
          several={
            filters.areas.length > 1
              ? `${filters.areas.length} areas`
              : undefined
          }
          allLabel="All areas"
          options={options.areas
            .filter((a) => a.hasScreenings || filters.areas.includes(a.id))
            .map((a) => ({ value: a.id, label: a.label }))}
        />
        <Select
          label="Format"
          name="format"
          value={filters.format}
          allLabel="All formats"
          options={options.formats.map((f) => ({
            value: f.id,
            label: f.label,
          }))}
        />
        <Select
          label="Time"
          name="time"
          value={filters.time}
          allLabel="Any time"
          options={TIMES_OF_DAY.map((t) => ({
            value: t,
            label: TIME_OF_DAY_LABELS[t],
          }))}
        />
      </div>

      {/* Desktop: "Clear filters" on its own line, only when something is set,
          so the four dropdowns always span the full width. */}
      {hasActiveListingFilters(filters) && (
        <div className="hidden justify-end md:flex">
          <ClearFilters filters={filters} today={today} />
        </div>
      )}

      <noscript>
        <button
          type="submit"
          className="h-10 rounded-md border border-line px-4 text-sm font-medium"
        >
          Apply filters
        </button>
      </noscript>

      <p aria-live="polite" className="sr-only">
        {isPending ? "Updating results" : ""}
      </p>
      {isPending && (
        <p aria-hidden className="text-xs text-muted">
          Updating…
        </p>
      )}
    </form>
  );
}

function Select({
  label,
  name,
  value,
  allLabel,
  options,
  several,
}: {
  label: string;
  name: string;
  value: string | undefined;
  /** Shown (and selected) when several values are selected, e.g. "2 areas". */
  several?: string;
  allLabel: string;
  options: { value: string; label: string }[];
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1">
      <label
        htmlFor={id}
        className="block text-xs font-medium tracking-wide text-muted"
      >
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          name={name}
          // Controlled by the URL: `key` remounts it when the value changes.
          key={several ?? value ?? ""}
          defaultValue={several ? SEVERAL : (value ?? "")}
          className={`h-10 w-full appearance-none truncate rounded-md border bg-surface pr-9 pl-3 text-sm focus:border-gold/60 ${
            value || several
              ? "border-gold/60 text-foreground"
              : "border-line text-foreground/90"
          }`}
        >
          {several && <option value={SEVERAL}>{several}</option>}
          <option value="">{allLabel}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" />
      </div>
    </div>
  );
}

/** Removes every filter and the search, keeping the selected date. */
function ClearFilters({
  filters,
  today,
}: {
  filters: ListingFilters;
  today: string;
}) {
  if (!hasActiveListingFilters(filters)) return null;
  return (
    <Link
      href={listingFiltersHref(clearAllFilters(filters), today)}
      scroll={false}
      className="text-sm whitespace-nowrap text-muted underline decoration-line underline-offset-4 transition-colors hover:text-gold"
    >
      Clear filters
    </Link>
  );
}
