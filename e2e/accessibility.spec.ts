import { expect, test } from "@playwright/test";
import { seriousA11yViolations, tomorrowInLondon } from "./helpers";

const tomorrow = tomorrowInLondon();

const PAGES = [
  ["What's on", `/?date=${tomorrow}`],
  ["What's on, filtered", `/?date=${tomorrow}&area=central`],
  ["Films", "/films"],
  ["Cinemas", "/cinemas"],
  ["Film page", "/films/dune-part-two-2024"],
  ["Cinema page", `/cinemas/vue-islington?date=${tomorrow}`],
  ["Not found", "/films/no-such-film"],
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
