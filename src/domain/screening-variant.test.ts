import { describe, expect, test } from "vitest";
import { screeningVariant, type VariantInput } from "./screening-variant";

const plain: VariantInput = {
  formats: [],
  audioDescribed: false,
  subtitled: false,
  hardOfHearing: false,
  relaxed: false,
  babyFriendly: false,
};

describe("screeningVariant", () => {
  test("no special format or accessibility: standard", () => {
    expect(screeningVariant(plain)).toBe("standard");
  });

  test("formats are sorted and deduplicated, so their order never matters", () => {
    expect(screeningVariant({ ...plain, formats: ["4dx", "3d"] })).toBe(
      "3d-4dx",
    );
    expect(screeningVariant({ ...plain, formats: ["3d", "4dx", "3D"] })).toBe(
      "3d-4dx",
    );
  });

  test("accessibility in a fixed order", () => {
    expect(
      screeningVariant({
        ...plain,
        babyFriendly: true,
        audioDescribed: true,
        subtitled: true,
      }),
    ).toBe("standard+ad+subtitled+baby");
    expect(
      screeningVariant({ ...plain, formats: ["imax"], hardOfHearing: true }),
    ).toBe("imax+hoh");
  });

  test("meaningful differences give different variants", () => {
    const variants = new Set([
      screeningVariant(plain),
      screeningVariant({ ...plain, formats: ["imax"] }),
      screeningVariant({ ...plain, formats: ["4dx", "3d"] }),
      screeningVariant({ ...plain, audioDescribed: true }),
      screeningVariant({ ...plain, relaxed: true }),
    ]);
    expect(variants.size).toBe(5);
  });

  test("screen, booking URL, availability and notes can't affect it", () => {
    // The input type doesn't even accept them; extra properties are ignored.
    const withExtras = {
      ...plain,
      screen: "NFT1",
      bookingUrl: "https://example.com/a",
      soldOut: true,
      notes: "Laser projection",
    };
    expect(screeningVariant(withExtras)).toBe(screeningVariant(plain));
  });
});
