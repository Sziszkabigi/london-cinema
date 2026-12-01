/**
 * Cinemas: list items, details, grouping by region, location labels and
 * outbound links.
 */
import { REGION_IDS, type RegionId, regionLabel } from "./regions";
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

export type RegionGroup = {
  /** null collects venues without a region. */
  region: RegionId | null;
  label: string;
  venues: VenueListItem[];
};

const byName = new Intl.Collator("en-GB", { sensitivity: "base" });

/**
 * Groups venues by region for the Cinemas page. Regions follow a fixed,
 * geographic order (Central, North, North West, East, South East, South
 * West, West), venues are sorted by name, and venues without a known region
 * come last under "Other areas".
 */
export function groupVenuesByRegion(venues: VenueListItem[]): RegionGroup[] {
  const groups = new Map<RegionId | null, VenueListItem[]>();
  for (const venue of venues) {
    // Treat an unknown stored value like a missing one, never as a group.
    const region =
      venue.area !== null && REGION_IDS.includes(venue.area)
        ? venue.area
        : null;
    const list = groups.get(region) ?? [];
    list.push(venue);
    groups.set(region, list);
  }

  const ordered: { region: RegionId | null; label: string }[] =
    REGION_IDS.filter((id) => groups.has(id)).map((id) => ({
      region: id,
      label: regionLabel(id),
    }));
  if (groups.has(null)) ordered.push({ region: null, label: "Other areas" });

  return ordered.map(({ region, label }) => ({
    region,
    label,
    venues: [...(groups.get(region) ?? [])].sort((a, b) =>
      byName.compare(a.name, b.name),
    ),
  }));
}

/**
 * Short place label shown next to a venue's name in listings, e.g.
 * "Greenwich". Falls back to the region ("Central") when there's no
 * neighbourhood, or null when neither is known.
 */
export function venuePlaceLabel(
  venue: Pick<VenueSummary, "area" | "neighbourhood">,
): string | null {
  if (venue.neighbourhood) return venue.neighbourhood;
  return venue.area ? regionLabel(venue.area) : null;
}

/**
 * Fuller location for a cinema's own page, e.g. "Greenwich, South East
 * London". Either part may be missing; null when both are.
 */
export function venueLocationLine(
  venue: Pick<VenueSummary, "area" | "neighbourhood">,
): string | null {
  const region = venue.area ? `${regionLabel(venue.area)} London` : null;
  const parts = [venue.neighbourhood, region].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : null;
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
