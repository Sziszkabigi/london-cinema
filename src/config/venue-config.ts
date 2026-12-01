/**
 * The shape of the curated venue list (src/config/venues.ts). See ADR 0003.
 *
 * Venues are configured, not discovered: ingestion only ever writes venues
 * listed here, and a data source never creates venues by itself.
 */
import type { RegionId } from "@/domain/regions";
import type { ChainId } from "@/domain/venues";

/** Data sources we can ingest from. Each venue names its authoritative one. */
export type SourceId = "clusterflick";

export type VenueConfig = {
  /** Our URL slug, e.g. "odeon-greenwich" → /cinemas/odeon-greenwich. Never change it once live. */
  slug: string;
  /** Display name, e.g. "ODEON Greenwich". */
  name: string;
  /** Chain, or null for independents. */
  chain: ChainId | null;
  /** Broad region for the "Area" filter, derived from the postcode. */
  region: RegionId;
  /** Local area shown with the venue, e.g. "Greenwich". Null if none fits. */
  neighbourhood: string | null;
  /** Each source's own id for this venue. */
  sources: Partial<Record<SourceId, string>>;
  /** The one source whose screenings we use for this venue (ADR 0002). */
  listingsSource: SourceId;
};
