import { expect, test } from "./test";
import { hasHorizontalOverflow, tomorrowInLondon } from "./helpers";

const tomorrow = tomorrowInLondon();

test("keyboard focus is always visible (gold outline)", async ({ page }) => {
  await page.goto(`/?date=${tomorrow}`);
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab");
    const outline = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const style = getComputedStyle(el);
      return {
        style: style.outlineStyle,
        width: parseFloat(style.outlineWidth),
      };
    });
    expect(outline, `tab stop ${i + 1}`).not.toBeNull();
    expect(outline?.style, `tab stop ${i + 1}`).not.toBe("none");
    expect(outline?.width, `tab stop ${i + 1}`).toBeGreaterThan(0);
  }
});

test("the main navigation is reachable and labelled", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Films" })).toBeVisible();
  await nav.getByRole("link", { name: "Cinemas" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/cinemas$/);
});

for (const width of [320, 375, 768, 1280]) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      "/",
      `/?date=${tomorrow}`,
      "/films",
      "/cinemas",
      `/films/dune-part-two-2024?date=${tomorrow}`,
      `/cinemas/vue-islington?date=${tomorrow}`,
    ]) {
      await page.goto(path);
      expect(await hasHorizontalOverflow(page), `${path} at ${width}px`).toBe(
        false,
      );
    }
  });
}
