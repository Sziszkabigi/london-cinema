/**
 * Broad London regions, used by the "Area" filter (ADR 0003).
 *
 * A venue's region is derived from its postcode's outward code (the part
 * before the space, e.g. "SE10" in "SE10 0DX"). The rules follow familiar
 * London postcode areas, with the inner districts numbered 1 (W1, SW1, SE1,
 * NW1, N1…) plus EC and WC counted as Central. North West (NW except
 * NW1, plus HA) is separate from North so neither region spans too far.
 *
 * Precise, distance-based location comes later with postcode search.
 */

export const REGIONS = {
  central: "Central",
  north: "North",
  "north-west": "North West",
  east: "East",
  "south-east": "South East",
  "south-west": "South West",
  west: "West",
} as const;

export type RegionId = keyof typeof REGIONS;

export const REGION_IDS = Object.keys(REGIONS) as RegionId[];

export function isRegionId(value: string): value is RegionId {
  return Object.hasOwn(REGIONS, value);
}

export function regionLabel(id: string): string {
  return isRegionId(id) ? REGIONS[id] : id;
}

/** Postcode areas (the letters) belonging to each non-central region. */
const AREA_TO_REGION: Record<string, RegionId> = {
  N: "north",
  EN: "north",
  NW: "north-west",
  HA: "north-west",
  E: "east",
  IG: "east",
  RM: "east",
  SE: "south-east",
  BR: "south-east",
  DA: "south-east",
  SW: "south-west",
  CR: "south-west",
  KT: "south-west",
  SM: "south-west",
  W: "west",
  TW: "west",
  UB: "west",
};

/** Areas whose district 1 (W1, SW1A, SE1, NW1, N1C…) counts as Central. */
const CENTRAL_DISTRICT_ONE = new Set(["W", "SW", "SE", "NW", "N"]);

/** "SE10 0DX" → { area: "SE", district: 10 }, or null if not a UK postcode. */
export function parseOutwardCode(
  postcode: string,
): { area: string; district: number } | null {
  const match = /^\s*([A-Z]{1,2})(\d{1,2})[A-Z]?\s*\d[A-Z]{2}\s*$/i.exec(
    postcode,
  );
  if (!match) return null;
  return { area: match[1].toUpperCase(), district: Number(match[2]) };
}

/**
 * The region for a London postcode, or null if it isn't a postcode we
 * recognise as London (the caller decides what to do then).
 *
 * Examples: "WC2H 7NA" → central, "SE1 8XT" → central, "SE10 0DX" →
 * south-east, "N1C 4DN" → central, "IG1 1BP" → east, "NW3 6TX" → north-west.
 */
export function regionForPostcode(postcode: string): RegionId | null {
  const outward = parseOutwardCode(postcode);
  if (!outward) return null;
  const { area, district } = outward;
  if (area === "EC" || area === "WC") return "central";
  if (district === 1 && CENTRAL_DISTRICT_ONE.has(area)) return "central";
  return AREA_TO_REGION[area] ?? null;
}
