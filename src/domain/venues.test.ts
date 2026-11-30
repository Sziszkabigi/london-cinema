import { describe, expect, test } from "vitest";
import {
  chainLabel,
  cinemaHref,
  groupVenuesByArea,
  mapUrl,
  type VenueListItem,
} from "./venues";

const venue = (
  slug: string,
  name: string,
  area: VenueListItem["area"],
): VenueListItem => ({ slug, name, chain: null, area, address: "London" });

describe("groupVenuesByArea", () => {
  const groups = groupVenuesByArea([
    venue("vue", "Vue Islington", "islington"),
    venue("pcc", "The Prince Charles Cinema", "west-end"),
    venue("x", "Mystery Cinema", null),
    venue("cw", "Cineworld Leicester Square", "west-end"),
  ]);

  test("areas by label, then 'Other areas' last", () => {
    expect(groups.map((g) => g.label)).toEqual([
      "Islington",
      "West End",
      "Other areas",
    ]);
  });

  test("venues within an area by name", () => {
    expect(groups[1].venues.map((v) => v.slug)).toEqual(["cw", "pcc"]);
  });

  test("no 'Other areas' group when every venue has an area", () => {
    expect(
      groupVenuesByArea([venue("vue", "Vue", "islington")]).map((g) => g.label),
    ).toEqual(["Islington"]);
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
