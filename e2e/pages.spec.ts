import { expect, test } from "@playwright/test";
import { tomorrowInLondon } from "./helpers";

const tomorrow = tomorrowInLondon();

test.describe("pages render with seed data", () => {
  test("What's on: heading, date selector and film cards", async ({ page }) => {
    await page.goto(`/?date=${tomorrow}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "What's on in London" }),
    ).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Choose a date" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 3, name: "Dune: Part Two" }),
    ).toBeVisible();
  });

  test("Films lists the seed films", async ({ page }) => {
    await page.goto("/films");
    await expect(
      page.getByRole("heading", { level: 1, name: "Films" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Dune: Part Two" }).first(),
    ).toBeVisible();
  });

  test("Cinemas groups venues by region, with neighbourhoods", async ({
    page,
  }) => {
    await page.goto("/cinemas");
    await expect(
      page.getByRole("heading", { level: 2, name: "Central" }),
    ).toBeVisible();
    await expect(page.getByText("7 cinemas")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Vue Islington" }),
    ).toBeVisible();
  });

  test("a film page shows its upcoming screenings by cinema", async ({
    page,
  }) => {
    await page.goto("/films/dune-part-two-2024");
    await expect(
      page.getByRole("heading", { level: 1, name: "Dune: Part Two" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Upcoming screenings" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Vue Islington" }).first(),
    ).toBeVisible();
  });

  test("a cinema page shows its location and listings", async ({ page }) => {
    await page.goto(`/cinemas/vue-islington?date=${tomorrow}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Vue Islington" }),
    ).toBeVisible();
    await expect(page.getByText("Islington, Central London")).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 3, name: "Dune: Part Two" }),
    ).toBeVisible();
  });

  test("unknown films and cinemas are real 404s", async ({ page }) => {
    for (const path of ["/films/no-such-film", "/cinemas/no-such-cinema"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(404);
    }
  });
});

test("booking links open in a new tab and say so", async ({ page }) => {
  await page.goto(`/cinemas/vue-islington?date=${tomorrow}`);
  const booking = page
    .getByRole("link", { name: /^Book .*\(opens in a new tab\)$/ })
    .first();
  await expect(booking).toHaveAttribute("target", "_blank");
  await expect(booking).toHaveAttribute("rel", /noopener/);
  await expect(booking).toHaveAttribute(
    "href",
    /^https:\/\/example\.com\/book/,
  );
});
