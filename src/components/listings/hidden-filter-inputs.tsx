import type { ListingFilters } from "@/domain/listing-filters";
import type { RawSearchParams } from "@/domain/whats-on-filters";

type Field = "date" | "q" | "areas" | "cinemas" | "format" | "time" | "page";

/** Filters as URL-style values (areas and cinemas repeated), ready to re-parse. */
export function toRaw(filters: ListingFilters): RawSearchParams {
  return {
    date: filters.date,
    q: filters.q,
    area: filters.areas,
    cinema: filters.cinemas,
    format: filters.format,
    time: filters.time,
    page: filters.page ? String(filters.page) : undefined,
  };
}

/**
 * Hidden inputs carrying the current filters, so a form submitted WITHOUT
 * JavaScript keeps them. Areas and cinemas become one input per selection
 * (repeated parameters). `except` lists the fields the form edits itself.
 */
export function HiddenFilterInputs({
  filters,
  except,
}: {
  filters: ListingFilters;
  except: Field[];
}) {
  const skip = new Set<Field>(except);
  const inputs: { name: string; value: string }[] = [];
  if (!skip.has("date")) inputs.push({ name: "date", value: filters.date });
  if (filters.q && !skip.has("q")) inputs.push({ name: "q", value: filters.q });
  if (!skip.has("areas")) {
    for (const area of filters.areas)
      inputs.push({ name: "area", value: area });
  }
  if (!skip.has("cinemas")) {
    for (const cinema of filters.cinemas) {
      inputs.push({ name: "cinema", value: cinema });
    }
  }
  if (filters.format && !skip.has("format")) {
    inputs.push({ name: "format", value: filters.format });
  }
  if (filters.time && !skip.has("time")) {
    inputs.push({ name: "time", value: filters.time });
  }
  if (filters.page && !skip.has("page")) {
    inputs.push({ name: "page", value: String(filters.page) });
  }
  return (
    <>
      {inputs.map(({ name, value }) => (
        <input
          key={`${name}=${value}`}
          type="hidden"
          name={name}
          value={value}
        />
      ))}
    </>
  );
}
