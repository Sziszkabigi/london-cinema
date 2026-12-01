/**
 * Cinemas: list items, details, grouping by area, and outbound links.
 */
import { AREA_IDS, type AreaId, areaLabel } from "./areas";
import type { VenueSummary } from "./listings";

/** Display names for chain ids; venues without a chain are independents. */
const CHAIN_LABELS = {
  cineworld: "Cineworld",
  odeon: "ODEON",
  vue: "Vue",
  picturehouse: "Picturehouse",
  everyman: "Everyman",
} as const satisfies Record<string, string>;

export type ChainId = keyof typeof CHAIN_LABELS;

export const CHAIN_IDS = Object.keys(CHAIN_LABELS) as ChainId[];

export function chainLabel(chain: string | null): string {
  if (chain === null) return "Independent";
  return Object.hasOwn(CHAIN_LABELS, chain)
    ? CHAIN_LABELS[chain as ChainId]
    : chain;
}

export type VenueListItem = VenueSummary & {
  address: string;
};

export type VenueDetails = VenueListItem & {
  latitude: number | null;
  longitude: number | null;
  websiteUrl: string | null;
};

export type AreaGroup = {
  /** null collects venues without an area. */
  area: AreaId | null;
  label: string;
  venues: VenueListItem[];
};

const byName = new Intl.Collator("en-GB", { sensitivity: "base" });

/**
 * Groups venues by area for the Cinemas page. Areas are ordered by label,
 * venues by name, and venues without an area come last under "Other areas".
 */
export function groupVenuesByArea(venues: VenueListItem[]): AreaGroup[] {
  const groups = new Map<AreaId | null, VenueListItem[]>();
  for (const venue of venues) {
    const list = groups.get(venue.area) ?? [];
    list.push(venue);
    groups.set(venue.area, list);
  }

  const known = AREA_IDS.filter((id) => groups.has(id))
    .map((id) => ({ area: id, label: areaLabel(id) }))
    .sort((a, b) => byName.compare(a.label, b.label));
  const ordered: { area: AreaId | null; label: string }[] = groups.has(null)
    ? [...known, { area: null, label: "Other areas" }]
    : known;

  return ordered.map(({ area, label }) => ({
    area,
    label,
    venues: [...(groups.get(area) ?? [])].sort((a, b) =>
      byName.compare(a.name, b.name),
    ),
  }));
}

/**
 * A map link that opens the venue in Google Maps (app or web), using its
 * documented URL format. No API key is needed, and nothing is sent to Google
 * unless the user clicks. Name plus address finds the venue itself rather than
 * just a pin at the coordinates.
 */
export function mapUrl(venue: Pick<VenueListItem, "name" | "address">): string {
  const query = encodeURIComponent(`${venue.name}, ${venue.address}`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

/** URL of a cinema's page; the date is left out when it's today. */
export function cinemaHref(slug: string, date: string, today: string): string {
  return date === today ? `/cinemas/${slug}` : `/cinemas/${slug}?date=${date}`;
}
