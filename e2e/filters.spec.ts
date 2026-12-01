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
 * Known issue (found in Stage 1): without JavaScript, content inside
 * <Suspense> boundaries (filters and listings) is sent hidden and never
 * revealed, because React reveals streamed content with an inline script.
 * Pages show skeletons only. On mobile, the filter panel also needs
 * JavaScript to open. Planned fix: before Stage 4 (see the plan). These
 * tests are expected to fail until then; `test.fail` reports it when they
 * start passing, so the marker can be removed.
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
    "/",
    "/films",
    "/cinemas",
    "/films/dune-part-two-2024",
    "/cinemas/vue-islington",
  ]) {
    test(`content is visible on ${path} (known issue)`, async ({ page }) => {
      test.fail(true, "Suspense-streamed content needs JavaScript to appear");
      await page.goto(path);
      await expect(page.locator("main h2, main h3").first()).toBeVisible({
        timeout: 3000,
      });
    });
  }

  test("the filter form works with its Apply button (known issue)", async ({
    page,
  }) => {
    test.fail(true, "Filters are streamed inside <Suspense>");
    await page.goto(`/?date=${tomorrow}`);
    await page.getByLabel("Area").selectOption("central", { timeout: 3000 });
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page).toHaveURL(/[?&]area=central/);
  });

  test("on mobile, filters can be reached (known issue)", async ({ page }) => {
    test.fail(true, "The mobile filter panel only opens with JavaScript");
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto(`/?date=${tomorrow}`);
    await expect(page.getByLabel("Area")).toBeVisible({ timeout: 3000 });
  });
});
