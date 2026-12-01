import { describe, expect, test } from "vitest";
import {
  chainLabel,
  cinemaHref,
  groupVenuesByRegion,
  mapUrl,
  type VenueListItem,
  venueLocationLine,
  venuePlaceLabel,
} from "./venues";

const venue = (
  slug: string,
  name: string,
  area: VenueListItem["area"],
  neighbourhood: string | null = null,
): VenueListItem => ({
  slug,
  name,
  chain: null,
  area,
  neighbourhood,
  address: "London",
});

describe("groupVenuesByRegion", () => {
  const groups = groupVenuesByRegion([
    venue("vue-harrow", "Vue Harrow", "north-west"),
    venue("pcc", "The Prince Charles Cinema", "central"),
    venue("x", "Mystery Cinema", null),
    venue("cw", "Cineworld Leicester Square", "central"),
    venue("odeon-greenwich", "ODEON Greenwich", "south-east"),
    venue("old", "Old Area Cinema", "west-end" as VenueListItem["area"]),
  ]);

  test("regions in geographic order, then 'Other areas' last", () => {
    expect(groups.map((g) => g.label)).toEqual([
      "Central",
      "North West",
      "South East",
      "Other areas",
    ]);
  });

  test("venues within a region by name", () => {
    expect(groups[0].venues.map((v) => v.slug)).toEqual(["cw", "pcc"]);
  });

  test("an unknown stored value (e.g. a pre-region area id) goes to 'Other areas'", () => {
    expect(groups.at(-1)?.venues.map((v) => v.slug)).toEqual(["x", "old"]);
  });

  test("no 'Other areas' group when every venue has a region", () => {
    expect(
      groupVenuesByRegion([venue("vue", "Vue", "central")]).map((g) => g.label),
    ).toEqual(["Central"]);
  });
});

describe("venue location labels", () => {
  test("listings show the neighbourhood, falling back to the region", () => {
    expect(
      venuePlaceLabel({ area: "south-east", neighbourhood: "Greenwich" }),
    ).toBe("Greenwich");
    expect(venuePlaceLabel({ area: "south-east", neighbourhood: null })).toBe(
      "South East",
    );
    expect(venuePlaceLabel({ area: null, neighbourhood: null })).toBeNull();
  });

  test("the cinema page shows neighbourhood and region", () => {
    expect(
      venueLocationLine({ area: "south-east", neighbourhood: "Greenwich" }),
    ).toBe("Greenwich, South East London");
    expect(venueLocationLine({ area: "central", neighbourhood: null })).toBe(
      "Central London",
    );
    expect(venueLocationLine({ area: null, neighbourhood: "Greenwich" })).toBe(
      "Greenwich",
    );
    expect(venueLocationLine({ area: null, neighbourhood: null })).toBeNull();
  });
});

describe("chainLabel", () => {
  test("known chains, unknown chains and independents", () => {
    expect(chainLabel("odeon")).toBe("ODEON");
    expect(chainLabel("curzon")).toBe("curzon");
    expect(chainLabel(null)).toBe("Independent");
  });
});

describe("mapUrl", () => {
  test("Google Maps search URL with the encoded name and address", () => {
    expect(
      mapUrl({
        name: "BFI Southbank",
        address: "Belvedere Road, London SE1 8XT",
      }),
    ).toBe(
      "https://www.google.com/maps/search/?api=1&query=BFI%20Southbank%2C%20Belvedere%20Road%2C%20London%20SE1%208XT",
    );
  });
});

describe("cinemaHref", () => {
  test("omits the date when it's today", () => {
    expect(cinemaHref("vue-islington", "2026-11-30", "2026-11-30")).toBe(
      "/cinemas/vue-islington",
    );
    expect(cinemaHref("vue-islington", "2026-12-02", "2026-11-30")).toBe(
      "/cinemas/vue-islington?date=2026-12-02",
    );
  });
});
