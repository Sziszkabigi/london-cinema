import { describe, expect, test } from "vitest";
import { parseOutwardCode, regionForPostcode, regionLabel } from "./regions";

describe("parseOutwardCode", () => {
  test("splits area letters and district number", () => {
    expect(parseOutwardCode("SE10 0DX")).toEqual({ area: "SE", district: 10 });
    expect(parseOutwardCode("W1D 7DH")).toEqual({ area: "W", district: 1 });
    expect(parseOutwardCode("n1c4dn")).toEqual({ area: "N", district: 1 });
  });

  test("rejects things that aren't postcodes", () => {
    expect(parseOutwardCode("London")).toBeNull();
    expect(parseOutwardCode("SE10")).toBeNull();
  });
});

describe("regionForPostcode", () => {
  test.each([
    // Central: EC, WC, and district 1 of W, SW, SE, NW, N
    ["WC2H 7NA", "central"], // Leicester Square
    ["EC2Y 8DS", "central"], // Barbican
    ["W1D 7DH", "central"], // Picturehouse Central
    ["SW1Y 4UE", "central"],
    ["SE1 8XT", "central"], // BFI Southbank
    ["NW1 7AY", "central"],
    ["N1 0PS", "central"], // Vue Islington
    ["N1C 4DN", "central"], // King's Cross
    // District 10+ is not district 1
    ["SE10 0DX", "south-east"], // The O2
    ["SW18 4TF", "south-west"], // Wandsworth
    ["N22 6YA", "north"], // Wood Green
    // North West: NW (except NW1) and HA
    ["NW3 6TX", "north-west"], // Hampstead
    ["NW3 5EL", "north-west"], // Swiss Cottage
    ["HA9 0RX", "north-west"], // Wembley
    ["HA1 1HS", "north-west"], // Harrow
    ["HA4 0EW", "north-west"], // South Ruislip
    // North: N (except N1/N1C) and EN
    ["N12 0GL", "north"], // North Finchley
    ["N8 9BY", "north"], // Crouch End
    ["EN1 1YQ", "north"], // Enfield
    // Other outer London postcode areas
    ["IG1 1BP", "east"], // Ilford
    ["E14 4AL", "east"], // West India Quay
    ["DA6 7RB", "south-east"], // Bexleyheath
    ["KT1 1QP", "south-west"], // Kingston
    ["TW13 7LX", "west"], // Feltham
    ["UB8 1LE", "west"], // Uxbridge
  ])("%s → %s", (postcode, region) => {
    expect(regionForPostcode(postcode)).toBe(region);
  });

  test("non-London postcode areas give null", () => {
    expect(regionForPostcode("M1 1AE")).toBeNull(); // Manchester
    expect(regionForPostcode("not a postcode")).toBeNull();
  });
});

describe("regionLabel", () => {
  test("labels, with unknown ids falling back to the id", () => {
    expect(regionLabel("south-east")).toBe("South East");
    expect(regionLabel("north-west")).toBe("North West");
    expect(regionLabel("mars")).toBe("mars");
  });
});
