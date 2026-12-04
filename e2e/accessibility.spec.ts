import { expect, test } from "./test";
import {
  londonDayFromToday,
  seriousA11yViolations,
  tomorrowInLondon,
} from "./helpers";

const tomorrow = tomorrowInLondon();

const PAGES = [
  ["What's on", `/?date=${tomorrow}`],
  ["What's on, filtered", `/?date=${tomorrow}&area=central`],
  ["Films", "/films"],
  ["Cinemas", "/cinemas"],
  // Tomorrow: the film page shows one date, and today's may be over.
  ["Film page", `/films/dune-part-two-2024?date=${tomorrow}`],
  ["Cinema page", `/cinemas/vue-islington?date=${tomorrow}`],
  ["Not found", "/films/no-such-film"],
  [
    "Film page, filtered (chips)",
    `/films/dune-part-two-2024?date=${tomorrow}&area=central&cinema=vue-islington&time=evening`,
  ],
  [
    "Cinema page, filtered (chips)",
    `/cinemas/vue-islington?date=${tomorrow}&format=imax&time=evening`,
  ],
  ["What's on, last day of the window", `/?date=${londonDayFromToday(6)}`],
  [
    "What's on, empty with filters",
    // Daily: Paddington 2 at Vue Islington only at 11:00 and 14:30.
    `/?date=${tomorrow}&q=paddington&cinema=vue-islington&time=evening`,
  ],
] as const;

for (const [name, path] of PAGES) {
  test(`${name}: no serious or critical accessibility violations`, async ({
    page,
  }, testInfo) => {
    await page.goto(path);
    expect(await seriousA11yViolations(page, testInfo)).toEqual([]);
  });
}

test("mobile filter panel open: no serious or critical violations", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(`/?date=${tomorrow}`);
  await page.getByRole("button", { name: /Filters/ }).click();
  expect(await seriousA11yViolations(page, testInfo)).toEqual([]);
});

for (const label of ["Area", "Cinema"]) {
  test(`${label} dropdown open, with selections: no serious or critical violations`, async ({
    page,
  }, testInfo) => {
    await page.goto(
      `/?date=${tomorrow}&area=central&cinema=picturehouse-central&cinema=vue-islington`,
    );
    await page
      .locator("summary")
      .filter({ hasText: new RegExp(`^${label}, `) })
      .click();
    await expect(page.getByRole("checkbox").first()).toBeVisible();
    expect(await seriousA11yViolations(page, testInfo)).toEqual([]);
  });
}

test("mobile date selector at 320 px: no serious or critical violations", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(`/?date=${londonDayFromToday(6)}`);
  expect(await seriousA11yViolations(page, testInfo)).toEqual([]);
});
