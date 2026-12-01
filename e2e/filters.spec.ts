import { expect, test } from "@playwright/test";
import { tomorrowInLondon } from "./helpers";

const tomorrow = tomorrowInLondon();

test.describe("filters (with JavaScript)", () => {
  test("choosing an area applies at once and can be cleared", async ({
    page,
  }) => {
    await page.goto(`/?date=${tomorrow}`);
    await page.getByLabel("Area").selectOption("central");
    await expect(page).toHaveURL(/[?&]area=central/);
    await expect(page.getByRole("heading", { level: 3 }).first()).toBeVisible();
    await page.getByRole("link", { name: "Clear filters" }).first().click();
    await expect(page).not.toHaveURL(/area=/);
    await expect(page).toHaveURL(new RegExp(`date=${tomorrow}`)); // date kept
  });

  test("choosing a cinema narrows the results to it", async ({ page }) => {
    await page.goto(`/?date=${tomorrow}`);
    await page
      .getByLabel("Cinema", { exact: true })
      .selectOption("vue-islington");
    await expect(page).toHaveURL(/[?&]cinema=vue-islington/);
    await expect(
      page.getByRole("link", { name: "Vue Islington" }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Picturehouse Central" }),
    ).toHaveCount(0);
  });

  test("invalid filter values are ignored, never an error", async ({
    page,
  }) => {
    const response = await page.goto(
      `/?date=${tomorrow}&area=mars&format=%3Cscript%3E&cinema=..%2Fetc`,
    );
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 3 }).first()).toBeVisible();
  });

  test("on mobile, filters sit behind a toggle", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto(`/?date=${tomorrow}`);
    const toggle = page.getByRole("button", { name: /Filters/ });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByLabel("Area")).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByLabel("Area")).toBeVisible();
  });
});

/**
 * Without JavaScript (fixed in Stage 1b): pages are rendered completely
 * before they're sent (no <Suspense> streaming), and on mobile the filter
 * panel is shown open, with an "Apply filters" button.
 */
test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("date links work as plain links", async ({ page }) => {
    await page.goto("/");
    await page
      .getByRole("navigation", { name: "Choose a date" })
      .getByRole("link")
      .nth(1)
      .click();
    await expect(page).toHaveURL(/[?&]date=\d{4}-\d{2}-\d{2}/);
  });

  for (const path of [
    `/?date=${tomorrow}`,
    "/films",
    "/cinemas",
    "/films/dune-part-two-2024",
    `/cinemas/vue-islington?date=${tomorrow}`,
  ]) {
    test(`content is visible on ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("main h2").first()).toBeVisible();
      await expect(page.locator("main h3").first()).toBeVisible();
    });
  }

  test("navigation and booking links are plain, working links", async ({
    page,
  }) => {
    await page.goto(`/?date=${tomorrow}`);
    await page.getByRole("link", { name: "Dune: Part Two" }).first().click();
    await expect(page).toHaveURL(/\/films\/dune-part-two-2024/);
    const booking = page
      .getByRole("link", { name: /\(opens in a new tab\)$/ })
      .first();
    await expect(booking).toHaveAttribute("href", /^https:\/\//);
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Cinemas" })
      .click();
    await expect(
      page.getByRole("link", { name: "Vue Islington" }),
    ).toBeVisible();
  });

  test("the filter form works with its Apply button", async ({ page }) => {
    await page.goto(`/?date=${tomorrow}`);
    await page.getByLabel("Area").selectOption("central");
    await page
      .getByLabel("Cinema", { exact: true })
      .selectOption("vue-islington");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page).toHaveURL(/[?&]area=central/);
    await expect(page).toHaveURL(/[?&]cinema=vue-islington/);
    await expect(
      page.getByRole("link", { name: "Vue Islington" }).first(),
    ).toBeVisible();
  });

  test("search works as a plain form", async ({ page }) => {
    await page.goto(`/?date=${tomorrow}`);
    await page
      .getByRole("searchbox", { name: "Search films or cinemas" })
      .fill("dune");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/[?&]q=dune/);
    await expect(
      page.getByRole("heading", { level: 3, name: "Dune: Part Two" }),
    ).toBeVisible();
  });

  test("on mobile, the filters are shown open (no toggle needed)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto(`/?date=${tomorrow}`);
    await expect(page.getByRole("button", { name: /^Filters/ })).toBeHidden();
    await expect(page.getByLabel("Area")).toBeVisible();
    await page.getByLabel("Area").selectOption("central");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page).toHaveURL(/[?&]area=central/);
  });
});
