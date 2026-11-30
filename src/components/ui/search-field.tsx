import { SearchIcon } from "./icons";

/**
 * The visual part of a search form: a labelled search input with an icon and
 * a gold "Search" button. Forms (SearchBar, FilmSearch) supply the behaviour.
 */
export function SearchField({
  label,
  placeholder,
  defaultValue,
  isPending = false,
}: {
  /** Accessible label (visually hidden; the placeholder shows the intent). */
  label: string;
  placeholder: string;
  defaultValue?: string;
  isPending?: boolean;
}) {
  return (
    <>
      <label htmlFor="search" className="sr-only">
        {label}
      </label>
      <div className="relative flex-1">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <input
          id="search"
          // Remount when the URL's search changes (e.g. "Clear filters"),
          // so the box always shows the active search.
          key={defaultValue ?? ""}
          type="search"
          name="q"
          defaultValue={defaultValue}
          placeholder={placeholder}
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
    </>
  );
}
