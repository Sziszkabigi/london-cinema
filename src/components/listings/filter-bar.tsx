"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { ChevronDownIcon, FilterIcon } from "@/components/ui/icons";
import { TIME_OF_DAY_LABELS, TIMES_OF_DAY } from "@/domain/time-of-day";
import {
  hasActiveFilters,
  parseWhatsOnFilters,
  whatsOnHref,
  type WhatsOnFilterOptions,
  type WhatsOnFilters,
} from "@/domain/whats-on-filters";
import { HiddenFilterInputs, toRaw } from "./hidden-filter-inputs";

/**
 * Cinema, area, format and time-of-day filters.
 *
 * - With JavaScript: each dropdown applies as soon as it changes (client-side
 *   navigation to the canonical URL, without scrolling to the top).
 * - Without JavaScript: a plain GET form with an "Apply" button.
 * - Mobile: with JavaScript, the dropdowns sit behind a "Filters" toggle
 *   showing how many are active. Without JavaScript the toggle is hidden and
 *   the dropdowns are always shown (see `data-collapsible` in globals.css).
 *   From md up they're always visible in one row.
 */
export function FilterBar({
  filters,
  today,
  options,
}: {
  filters: WhatsOnFilters;
  today: string;
  options: WhatsOnFilterOptions;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();

  const activeCount = [
    filters.cinema,
    filters.area,
    filters.format,
    filters.time,
  ].filter(Boolean).length;

  function apply(form: HTMLFormElement) {
    const raw = Object.fromEntries(
      [...new FormData(form)].map(([key, value]) => [key, String(value)]),
    );
    // Start from the current filters (date, search), overlay the form values,
    // and re-validate with the same parser the server uses.
    const next = parseWhatsOnFilters({ ...toRaw(filters), ...raw }, today);
    startTransition(() => {
      router.push(whatsOnHref(next, today), { scroll: false });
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
      onChange={(event) => apply(event.currentTarget)}
      className="space-y-3"
    >
      <HiddenFilterInputs
        filters={filters}
        except={["cinema", "area", "format", "time"]}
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
          value={filters.cinema}
          allLabel="All cinemas"
          options={options.cinemas.map((c) => ({
            value: c.slug,
            label: c.name,
          }))}
        />
        <Select
          label="Area"
          name="area"
          value={filters.area}
          allLabel="All areas"
          options={options.areas.map((a) => ({ value: a.id, label: a.label }))}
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
      {hasActiveFilters(filters) && (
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
}: {
  label: string;
  name: string;
  value: string | undefined;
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
          key={value ?? ""}
          defaultValue={value ?? ""}
          className={`h-10 w-full appearance-none truncate rounded-md border bg-surface pr-9 pl-3 text-sm focus:border-gold/60 ${
            value
              ? "border-gold/60 text-foreground"
              : "border-line text-foreground/90"
          }`}
        >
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
  filters: WhatsOnFilters;
  today: string;
}) {
  if (!hasActiveFilters(filters)) return null;
  return (
    <Link
      href={whatsOnHref({ date: filters.date }, today)}
      scroll={false}
      className="text-sm whitespace-nowrap text-muted underline decoration-line underline-offset-4 transition-colors hover:text-gold"
    >
      Clear filters
    </Link>
  );
}
