import { expect, type Locator, test } from "./test";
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
    // Tomorrow: today's screenings may already have started.
    await page.goto(`/films/dune-part-two-2024?date=${tomorrowInLondon()}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Dune: Part Two" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: /^Tomorrow/ }),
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
    .getByRole("link", {
      name: /^\d{2}:\d{2}\b.*, book .*\(opens in a new tab\)$/,
    })
    .first();
  await expect(booking).toHaveAttribute("target", "_blank");
  await expect(booking).toHaveAttribute("rel", /noopener/);
  await expect(booking).toHaveAttribute(
    "href",
    /^https:\/\/example\.com\/book/,
  );
});

/** Visible text of an element: its text without visually hidden parts. */
async function visibleText(locator: Locator) {
  return locator.evaluate((el) => {
    const copy = el.cloneNode(true) as HTMLElement;
    copy.querySelectorAll(".sr-only").forEach((n) => n.remove());
    return (copy.textContent ?? "").replace(/\s+/g, " ").trim();
  });
}
/** Accessible name from content: all text, including visually hidden text. */
async function nameFromContent(locator: Locator) {
  return locator.evaluate((el) =>
    (el.textContent ?? "").replace(/\s+/g, " ").trim(),
  );
}

test("booking links: the name starts with exactly the visible text (WCAG 2.5.3)", async ({
  page,
}) => {
  await page.goto(`/cinemas/vue-islington?date=${tomorrow}`);
  const links = page.getByRole("link", {
    name: /, book .*\(opens in a new tab\)$/,
  });
  const count = await links.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const link = links.nth(i);
    expect(await link.getAttribute("aria-label")).toBeNull();
    const visible = await visibleText(link);
    const name = await nameFromContent(link);
    expect(visible).toMatch(/^\d{2}:\d{2}/);
    expect(name.startsWith(visible), `"${visible}" vs "${name}"`).toBe(true);
    expect(name).toMatch(
      /, book Dune: Part Two at Vue Islington|, book .+ at Vue Islington/,
    );
  }
});

test("abbreviated badges keep their visible text and add the meaning", async ({
  page,
}) => {
  // Seed: daily subtitled showings of Parasite. Tomorrow, not today: the
  // film page shows one date (today by default), and today's may be over.
  await page.goto(`/films/parasite-2019?date=${tomorrow}`);
  const link = page
    // Chrome adds a space after the badge line (a flex container), hence \s*.
    .getByRole("link", { name: /SUB \(Subtitled\)\s*, book Parasite/ })
    .first();
  await expect(link).toBeVisible();
  expect(await visibleText(link)).toMatch(/^\d{2}:\d{2} SUB$/);
});

test("date pills: the name starts with exactly the visible text (WCAG 2.5.3)", async ({
  page,
}) => {
  await page.goto("/");
  const pills = page
    .getByRole("navigation", { name: "Choose a date" })
    .getByRole("link");
  const count = await pills.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < Math.min(count, 14); i++) {
    const pill = pills.nth(i);
    if (!(await pill.isVisible())) continue; // the other layout's copy
    const visible = await visibleText(pill);
    const name = await nameFromContent(pill);
    expect(name.startsWith(visible), `"${visible}" vs "${name}"`).toBe(true);
    expect(name).toMatch(/, \w+day \d{1,2} \w+$/); // ", Thursday 3 December"
  }
});
