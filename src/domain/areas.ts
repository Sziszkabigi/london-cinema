/**
 * London areas, used to group and filter venues.
 *
 * The database stores the id (`venues.area = 'kings-cross'`), which is also
 * what appears in URLs (`?area=kings-cross`). The display label lives only
 * here, so renaming an area never needs a migration. Venues are curated in
 * code, so a new area is added here first. TypeScript then rejects any venue
 * whose area isn't listed.
 */
export const AREAS = {
  "west-end": "West End",
  islington: "Islington",
  "kings-cross": "King's Cross",
  "south-bank": "South Bank",
} as const;

export type AreaId = keyof typeof AREAS;

export const AREA_IDS = Object.keys(AREAS) as AreaId[];

export function isAreaId(value: string): value is AreaId {
  return Object.hasOwn(AREAS, value);
}

/** Display label for an area id. Unknown ids fall back to the id itself. */
export function areaLabel(id: string): string {
  return isAreaId(id) ? AREAS[id] : id;
}
