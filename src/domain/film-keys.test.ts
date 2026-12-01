import { describe, expect, test } from "vitest";
import {
  eventKey,
  isGenericTitle,
  normaliseTitle,
  packageKey,
  programmeKey,
  titleKey,
  tmdbKey,
} from "./film-keys";
import { slugify } from "./slug";

describe("film identity keys", () => {
  test("tmdb, programme and event keys", () => {
    expect(tmdbKey(348)).toBe("tmdb:348");
    expect(programmeKey("clusterflick", "pcc", "pcc-1")).toBe(
      "programme:clusterflick/pcc/pcc-1",
    );
    expect(eventKey("clusterflick", "pcc", "pcc-9")).toBe(
      "event:clusterflick/pcc/pcc-9",
    );
  });

  test("packages: sorted, de-duplicated ids; at least two", () => {
    expect(packageKey([644120, 431591])).toBe("package:431591+644120");
    expect(packageKey([431591, 644120, 431591])).toBe("package:431591+644120");
    expect(packageKey([185025])).toBeNull(); // too thin to be evidence
    expect(packageKey([])).toBeNull();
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

  test("title keys have no runtime (cinemas report runtimes differently)", () => {
    expect(titleKey("The Four")).toBe("title:the four");
    expect(titleKey("THE FOUR!")).toBe(titleKey("The Four"));
    expect(titleKey("???")).toBe("title:???");
  });
});

describe("generic titles", () => {
  test.each([
    "Secret Screening",
    "Mystery Movie",
    "Mystery B-Movie",
    "Mystery Movie Marathon",
    "Surprise Film!",
    "Unlimited Secret Screening",
    "Sneak Preview",
    "Film TBA",
    "TBC",
    "Members' Screening",
    "Member Preview",
  ])("%s is generic", (title) => {
    expect(isGenericTitle(title)).toBe(true);
  });

  test.each([
    "The Four",
    "We're Going on a Bear Hunt + The Tiger Who Came to Tea",
    "Flashback Films at Everyman Muswell Hill: Dementia Friendly Screenings",
    "Hamaguchi Shorts I",
    "Secretariat", // a word boundary, not a substring
  ])("%s is not generic", (title) => {
    expect(isGenericTitle(title)).toBe(false);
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
