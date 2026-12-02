"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { ChevronDownIcon, CloseIcon, FilterIcon } from "@/components/ui/icons";
import {
  activeFilterCount,
  type CinemaOption,
  cinemaChoices,
  cinemasWithinAreas,
  clearAllFilters,
  hasActiveListingFilters,
  type ListingFilterOptions,
  type ListingFilters,
  listingFiltersHref,
  MAX_SELECTED_CINEMAS,
  matchesCinemaSearch,
  normaliseAreas,
  normaliseCinemas,
  selectionSummary,
} from "@/domain/listing-filters";
import { REGION_IDS, type RegionId, regionLabel } from "@/domain/regions";
import {
  isTimeOfDay,
  TIME_OF_DAY_LABELS,
  TIMES_OF_DAY,
} from "@/domain/time-of-day";
import { HiddenFilterInputs } from "./hidden-filter-inputs";
import { MultiSelectMenu } from "./multi-select-menu";

/** Desktop applies changes after this pause, so several ticks are one update. */
const APPLY_DELAY_MS = 400;

type Selection = Pick<ListingFilters, "areas" | "cinemas" | "time" | "format">;

/**
 * Area, cinema, time-of-day and format filters, in that order everywhere.
 *
 * - Area and Cinema are multi-select dropdowns (<details> with checkboxes).
 *   The Cinema list is limited to the selected areas and has a search box
 *   that only narrows the list (it never reloads the results). Changing the
 *   areas deselects cinemas outside them at once.
 * - Desktop (md and up), with JavaScript: changes apply automatically after
 *   a short pause. Mobile: the filters sit behind a "Filters" toggle and
 *   apply with "Show results".
 * - Without JavaScript: the same form, submitted with "Apply filters"; the
 *   page then redirects to the canonical URL. On mobile the panel is open.
 * - The applied areas and cinemas also appear as removable chips (links).
 */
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
  const [panelOpen, setPanelOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<"area" | "cinema" | null>(null);
  const [selection, setSelection] = useState<Selection>(() => pick(filters));
  const panelId = useId();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const isDesktop = useIsDesktop();

  // When the URL changes (chips, date links, back button, or our own
  // update), start again from it, unless another change is about to apply.
  const appliedHref = listingFiltersHref(filters, today);
  useEffect(() => {
    if (timer.current === undefined) setSelection(pick(filters));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the URL
  }, [appliedHref]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const regionOf = useMemo(
    () => new Map(options.cinemas.map((c) => [c.slug, c.region])),
    [options.cinemas],
  );
  const cinemaName = useMemo(
    () => new Map(options.cinemas.map((c) => [c.slug, c.name])),
    [options.cinemas],
  );

  // Opening one menu closes the other. A menu reporting that it closed only
  // matters while it's the open one (otherwise its delayed "toggle" event,
  // fired because the other menu opened, would close that one too).
  function toggleMenu(menu: "area" | "cinema", open: boolean) {
    setOpenMenu((current) => (open ? menu : current === menu ? null : current));
  }

  const navigate = useCallback(
    (next: Selection) => {
      clearTimeout(timer.current);
      timer.current = undefined;
      const href = listingFiltersHref(
        { ...filters, ...next, page: undefined },
        today,
      );
      if (href === appliedHref) return;
      startTransition(() => router.push(href, { scroll: false }));
    },
    [filters, today, appliedHref, router],
  );

  /** Updates the selection; on desktop it applies after a pause. */
  function change(next: Selection, delay = APPLY_DELAY_MS) {
    setSelection(next);
    if (!isDesktop) return; // mobile: "Show results"
    clearTimeout(timer.current);
    timer.current = setTimeout(() => navigate(next), delay);
  }

  function setAreas(areas: RegionId[]) {
    const normalised = normaliseAreas(areas);
    change({
      ...selection,
      areas: normalised,
      // Cinemas outside the new areas are deselected at once.
      cinemas: cinemasWithinAreas(selection.cinemas, normalised, regionOf),
    });
  }

  function setCinemas(cinemas: string[]) {
    change({ ...selection, cinemas: normaliseCinemas(cinemas) });
  }

  const cinemas = cinemaChoices(
    options.cinemas,
    selection.areas,
    selection.cinemas,
  );
  const count = activeFilterCount(filters);

  return (
    <form
      method="get"
      action="/"
      aria-label="Filter screenings"
      aria-busy={isPending}
      onSubmit={(event) => {
        // With JavaScript ("Show results", or Enter): go to the canonical URL.
        event.preventDefault();
        setOpenMenu(null);
        setPanelOpen(false);
        navigate(selection);
      }}
      className="space-y-3"
    >
      <HiddenFilterInputs
        filters={filters}
        except={["areas", "cinemas", "time", "format", "page"]}
      />

      <div className="flex items-center justify-between gap-3 md:hidden">
        <button
          type="button"
          data-requires-js
          aria-expanded={panelOpen}
          aria-controls={panelId}
          onClick={() => setPanelOpen((open) => !open)}
          className={`inline-flex h-10 items-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors ${
            count > 0
              ? "border-gold/60 text-gold"
              : "border-line text-foreground"
          }`}
        >
          <FilterIcon />
          <span>{count > 0 ? `Filters (${count})` : "Filters"}</span>
          <ChevronDownIcon
            className={`size-4 transition-transform ${panelOpen ? "rotate-180" : ""}`}
          />
        </button>
        <ClearFilters filters={filters} today={today} />
      </div>

      <div
        id={panelId}
        data-collapsible
        data-open={panelOpen ? "" : undefined}
        className="space-y-3"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
          <MultiSelectMenu
            label="Area"
            summary={selectionSummary(selection.areas.map(regionLabel), {
              all: "All areas",
              plural: "areas",
            })}
            isActive={selection.areas.length > 0}
            open={openMenu === "area"}
            onOpenChange={(open) => toggleMenu("area", open)}
          >
            <fieldset className="space-y-0.5">
              <legend className="sr-only">Areas</legend>
              {options.areas.map((area) => (
                <Checkbox
                  key={area.id}
                  name="area"
                  value={area.id}
                  label={area.label}
                  checked={selection.areas.includes(area.id)}
                  onChange={(checked) =>
                    setAreas(
                      checked
                        ? [...selection.areas, area.id]
                        : selection.areas.filter((a) => a !== area.id),
                    )
                  }
                />
              ))}
            </fieldset>
            {selection.areas.length > 0 && (
              <MenuClear onClick={() => setAreas([])}>Clear areas</MenuClear>
            )}
          </MultiSelectMenu>

          <MultiSelectMenu
            label="Cinema"
            summary={selectionSummary(
              selection.cinemas.map((slug) => cinemaName.get(slug) ?? slug),
              { all: "All cinemas", plural: "cinemas" },
            )}
            isActive={selection.cinemas.length > 0}
            open={openMenu === "cinema"}
            onOpenChange={(open) => toggleMenu("cinema", open)}
          >
            <CinemaPicker
              cinemas={cinemas}
              areas={selection.areas}
              selected={selection.cinemas}
              onChange={setCinemas}
            />
            {selection.cinemas.length > 0 && (
              <MenuClear onClick={() => setCinemas([])}>
                Clear cinemas
              </MenuClear>
            )}
          </MultiSelectMenu>

          <Select
            label="Time"
            name="time"
            value={selection.time}
            allLabel="Any time"
            options={TIMES_OF_DAY.map((t) => ({
              value: t,
              label: TIME_OF_DAY_LABELS[t],
            }))}
            onChange={(value) =>
              change(
                {
                  ...selection,
                  time: value && isTimeOfDay(value) ? value : undefined,
                },
                0,
              )
            }
          />
          <Select
            label="Format"
            name="format"
            value={selection.format}
            allLabel="All formats"
            options={options.formats.map((f) => ({
              value: f.id,
              label: f.label,
            }))}
            onChange={(value) =>
              change({ ...selection, format: value || undefined }, 0)
            }
          />
        </div>

        {/* Mobile, with JavaScript: changes wait for this button. */}
        <button
          type="submit"
          data-requires-js
          className="h-10 w-full rounded-md bg-gold px-4 text-sm font-semibold text-background md:hidden"
        >
          Show results
        </button>
      </div>

      {/* Block, so the form's spacing applies (noscript is inline). */}
      <noscript className="block">
        <button
          type="submit"
          className="h-10 rounded-md border border-line px-4 text-sm font-medium"
        >
          Apply filters
        </button>
      </noscript>

      <SelectionChips
        filters={filters}
        today={today}
        cinemaName={cinemaName}
        regionOf={regionOf}
      />

      <p aria-live="polite" className="sr-only">
        {isPending ? "Updating results" : ""}
      </p>
    </form>
  );
}

function pick(filters: ListingFilters): Selection {
  return {
    areas: filters.areas,
    cinemas: filters.cinemas,
    time: filters.time,
    format: filters.format,
  };
}

/** True from md (48rem) up, where changes apply automatically. */
function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 48rem)");
    const update = () => setIsDesktop(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return isDesktop;
}

function Checkbox({
  name,
  value,
  label,
  checked,
  disabled = false,
  onChange,
}: {
  name: string;
  value: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      className={`flex min-h-11 items-center gap-3 rounded px-2 text-sm md:min-h-9 ${
        disabled
          ? "cursor-not-allowed text-muted"
          : "cursor-pointer hover:bg-background/60"
      }`}
    >
      <input
        type="checkbox"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.checked)}
        className="size-4 shrink-0 accent-gold"
      />
      <span className="min-w-0 truncate">{label}</span>
    </label>
  );
}

/**
 * The Cinema list: a search box that only narrows the list (it has no name,
 * so it's never submitted, and Enter doesn't submit the form), then the
 * cinemas grouped by region. At most 20 can be selected.
 */
function CinemaPicker({
  cinemas,
  areas,
  selected,
  onChange,
}: {
  cinemas: CinemaOption[];
  areas: RegionId[];
  selected: string[];
  onChange: (cinemas: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const searchId = useId();
  const atLimit = selected.length >= MAX_SELECTED_CINEMAS;
  const shown = cinemas.filter((c) => matchesCinemaSearch(c, query));
  const groups = [...REGION_IDS, null]
    .map((region) => ({
      region,
      cinemas: shown.filter((c) => c.region === region),
    }))
    .filter((g) => g.cinemas.length > 0);
  // Region headings help only when the list spans several regions.
  const showHeadings = areas.length !== 1 && groups.length > 1;

  return (
    <div className="space-y-2">
      <div data-requires-js>
        <label htmlFor={searchId} className="sr-only">
          Search cinemas
        </label>
        <input
          id={searchId}
          type="search"
          autoComplete="off"
          placeholder="Search cinemas"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
          className="h-9 w-full rounded-md border border-line bg-background px-3 text-sm text-foreground placeholder:text-muted focus:border-gold/60"
        />
        <p aria-live="polite" className="sr-only">
          {query
            ? `${shown.length} ${shown.length === 1 ? "cinema" : "cinemas"} found`
            : ""}
        </p>
      </div>

      <fieldset className="max-h-72 space-y-2 overflow-y-auto pr-1">
        <legend className="sr-only">Cinemas</legend>
        {groups.length === 0 && (
          <p className="px-2 py-2 text-sm text-muted">No cinemas match.</p>
        )}
        {groups.map(({ region, cinemas: inRegion }) => (
          <div key={region ?? "other"} className="space-y-0.5">
            {showHeadings && (
              <p
                aria-hidden
                className="px-2 pt-1 text-[11px] font-medium tracking-wider text-muted uppercase"
              >
                {region ? regionLabel(region) : "Other"}
              </p>
            )}
            {inRegion.map((cinema) => {
              const checked = selected.includes(cinema.slug);
              return (
                <Checkbox
                  key={cinema.slug}
                  name="cinema"
                  value={cinema.slug}
                  label={cinema.name}
                  checked={checked}
                  disabled={!checked && atLimit}
                  onChange={(isChecked) =>
                    onChange(
                      isChecked
                        ? [...selected, cinema.slug]
                        : selected.filter((s) => s !== cinema.slug),
                    )
                  }
                />
              );
            })}
          </div>
        ))}
      </fieldset>

      <p role="status" className="px-2 text-xs text-muted empty:hidden">
        {atLimit
          ? `${MAX_SELECTED_CINEMAS} cinemas selected, the maximum. Remove one to choose another, or choose areas instead.`
          : ""}
      </p>
    </div>
  );
}

/** A dropdown's "Clear" action (with JavaScript; chips work without it). */
function MenuClear({
  onClick,
  children,
}: {
  onClick: () => void;
  children: string;
}) {
  return (
    <div data-requires-js className="mt-2 border-t border-line pt-2">
      <button
        type="button"
        onClick={onClick}
        className="px-2 text-sm text-muted underline decoration-line underline-offset-4 transition-colors hover:text-gold"
      >
        {children}
      </button>
    </div>
  );
}

function Select({
  label,
  name,
  value,
  allLabel,
  options,
  onChange,
}: {
  label: string;
  name: string;
  value: string | undefined;
  allLabel: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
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
          value={value ?? ""}
          onChange={(event) => onChange(event.currentTarget.value)}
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

/**
 * The applied area and cinema selections as removable chips, plus "Clear
 * filters" (desktop). Plain links, so they work with or without JavaScript.
 * Removing an area also removes the cinemas only it allowed.
 */
function SelectionChips({
  filters,
  today,
  cinemaName,
  regionOf,
}: {
  filters: ListingFilters;
  today: string;
  cinemaName: ReadonlyMap<string, string>;
  regionOf: ReadonlyMap<string, RegionId | null>;
}) {
  const chips = [
    ...filters.areas.map((area) => {
      const areas = filters.areas.filter((a) => a !== area);
      return {
        key: `area:${area}`,
        label: regionLabel(area),
        href: listingFiltersHref(
          {
            ...filters,
            areas,
            cinemas: cinemasWithinAreas(filters.cinemas, areas, regionOf),
            page: undefined,
          },
          today,
        ),
      };
    }),
    ...filters.cinemas.map((cinema) => ({
      key: `cinema:${cinema}`,
      label: cinemaName.get(cinema) ?? cinema,
      href: listingFiltersHref(
        {
          ...filters,
          cinemas: filters.cinemas.filter((c) => c !== cinema),
          page: undefined,
        },
        today,
      ),
    })),
  ];
  if (chips.length === 0 && !hasActiveListingFilters(filters)) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.length > 0 && (
        <ul
          aria-label="Selected areas and cinemas"
          className="flex flex-wrap gap-2"
        >
          {chips.map((chip) => (
            <li key={chip.key}>
              <Link
                href={chip.href}
                scroll={false}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-gold/40 pr-2.5 pl-3 text-xs text-foreground transition-colors hover:border-gold hover:text-gold"
              >
                <span className="sr-only">Remove </span>
                {chip.label}
                <CloseIcon />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <span className="ml-auto hidden md:inline">
        <ClearFilters filters={filters} today={today} />
      </span>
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
