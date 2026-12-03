import { describe, expect, it } from "vitest";
import { SEED_PROGRAMME } from "./data";

/**
 * The seed screenings the browser tests rely on (e2e/*.spec.ts) must be
 * **daily**: the tests use "tomorrow", a different weekday on every run, so
 * a weekday-only screening would make them pass on some days and fail on
 * others (GitHub CI #11: The Godfather at BFI Southbank is only on Tuesdays
 * and Thursdays). Checked here on any day, instead of in CI on some days.
 *
 * If a test needs another screening, add it to this list (and keep it
 * daily), or use the e2e fixtures (e2e/fixtures.ts).
 */
const RELIED_ON: [venue: string, film: string, times: string[]][] = [
  ["vue-islington", "dune-part-two-2024", ["17:00", "20:15"]],
  ["vue-islington", "paddington-2-2017", ["11:00", "14:30"]],
  ["vue-islington", "parasite-2019", ["20:30"]],
  ["everyman-kings-cross", "dune-part-two-2024", ["16:30", "20:00"]],
  [
    "cineworld-leicester-square",
    "dune-part-two-2024",
    ["13:00", "17:15", "20:45"],
  ],
  ["cineworld-leicester-square", "the-matrix-1999", ["18:30"]],
  ["odeon-luxe-leicester-square", "dune-part-two-2024", ["14:00", "19:00"]],
  ["picturehouse-central", "parasite-2019", ["15:45", "18:15"]],
  ["prince-charles-cinema", "alien-1979", ["18:45"]],
];

describe("seed screenings relied on by the browser tests", () => {
  it.each(RELIED_ON)("%s: %s is on every day", (venue, film, times) => {
    const daily = SEED_PROGRAMME.filter(
      (e) => e.venue === venue && e.film === film && !e.weekdays,
    );
    expect(daily.flatMap((e) => e.times)).toEqual(
      expect.arrayContaining(times),
    );
  });

  it("no daily evening Paddington 2 at Vue Islington (the empty-state test)", () => {
    const evening = SEED_PROGRAMME.filter(
      (e) =>
        e.venue === "vue-islington" &&
        e.film === "paddington-2-2017" &&
        e.times.some((t) => t >= "17:00"),
    );
    expect(evening).toEqual([]);
  });

  it("Cineworld's daily Dune and Matrix times are exactly these", () => {
    const at = (film: string) =>
      SEED_PROGRAMME.filter(
        (e) =>
          e.venue === "cineworld-leicester-square" &&
          e.film === film &&
          !e.weekdays,
      ).flatMap((e) => e.times);
    expect(at("dune-part-two-2024")).toEqual(["13:00", "17:15", "20:45"]);
    expect(at("the-matrix-1999")).toEqual(["18:30"]);
    // ...and no weekday-only Dune or Matrix there that would add times.
    expect(
      SEED_PROGRAMME.filter(
        (e) =>
          e.venue === "cineworld-leicester-square" &&
          ["dune-part-two-2024", "the-matrix-1999"].includes(e.film) &&
          e.weekdays,
      ),
    ).toEqual([]);
  });
});
