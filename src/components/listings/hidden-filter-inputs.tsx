import type { WhatsOnFilters } from "@/domain/whats-on-filters";

/** Filters as plain URL-style values, ready to re-parse with parseWhatsOnFilters. */
export function toRaw(
  filters: WhatsOnFilters,
): Record<string, string | undefined> {
  return { ...filters };
}

/**
 * Hidden inputs carrying the current filters, so a form submitted WITHOUT
 * JavaScript keeps them. `except` lists the fields the form edits itself.
 */
export function HiddenFilterInputs({
  filters,
  except,
}: {
  filters: WhatsOnFilters;
  except: (keyof WhatsOnFilters)[];
}) {
  const skip = new Set<string>(except);
  return (
    <>
      {Object.entries(filters).map(([name, value]) =>
        value && !skip.has(name) ? (
          <input key={name} type="hidden" name={name} value={value} />
        ) : null,
      )}
    </>
  );
}
