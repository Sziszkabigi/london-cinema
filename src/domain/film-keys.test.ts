import { describe, expect, test } from "vitest";
import { normaliseTitle, programmeKey, titleKey, tmdbKey } from "./film-keys";
import { slugify } from "./slug";

describe("film identity keys", () => {
  test("tmdb and programme keys", () => {
    expect(tmdbKey(348)).toBe("tmdb:348");
    expect(
      programmeKey(
        "clusterflick",
        "princecharlescinema.com",
        "princecharlescinema.com-1865247",
      ),
    ).toBe(
      "programme:clusterflick/princecharlescinema.com/princecharlescinema.com-1865247",
    );
  });

  test("normalised titles ignore case, accents, punctuation and spacing", () => {
    expect(normaliseTitle("Secret Screening!")).toBe("secret screening");
    expect(normaliseTitle("  secret   SCREENING ")).toBe("secret screening");
    expect(normaliseTitle("Amélie")).toBe("amelie");
    expect(normaliseTitle("Fast & Furious")).toBe(
      normaliseTitle("Fast and Furious"),
    );
    expect(normaliseTitle("Schindler's List")).toBe("schindlers list");
  });

  test("a title of punctuation still gets a non-empty key", () => {
    expect(titleKey("???", null)).toBe("title:???");
  });

  test("unmatched films: same title and runtime match; a different runtime doesn't", () => {
    expect(titleKey("The Four", 135)).toBe("title:the four/135m");
    expect(titleKey("THE FOUR!", 135)).toBe(titleKey("The Four", 135));
    expect(titleKey("Bear Hunt", 53)).not.toBe(titleKey("Bear Hunt", 60));
    expect(titleKey("Secret Screening", null)).toBe("title:secret screening");
  });
});

describe("slugify", () => {
  test.each([
    ["Alien", "alien"],
    ["Kill Bill: Vol. 1", "kill-bill-vol-1"],
    ["Amélie", "amelie"],
    ["King's Cross", "kings-cross"],
    ["Fast & Furious", "fast-and-furious"],
    ["  --Hello--  ", "hello"],
    ["???", ""],
  ])("%s → %s", (title, slug) => {
    expect(slugify(title)).toBe(slug);
  });

  test("long titles are cut at a hyphen, leaving room for a suffix", () => {
    const slug = slugify("word ".repeat(40));
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith("-")).toBe(false);
    expect(slug).toMatch(/^(word-)*word$/);
  });
});
