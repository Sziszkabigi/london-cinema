import { expect, type Page, test } from "./test";
import { LIMIT_FIXTURE, limitFixtureDate, PAGING_FIXTURE } from "./fixtures";
import {
  seriousA11yViolations,
  todayInLondon,
  tomorrowInLondon,
} from "./helpers";

/**
 * Stage 7: What's on, paginated (docs/plans/ui-performance.md).
 *
 * Test data (e2e/fixtures.ts) on the fixture day (today + 3): the limit
 * film at 21 test cinemas (one screening each, 20:00), 18 paging films (one
 * screening each, 20:00–20:17, at test cinema 02), plus the seed's films.
 */
const day = limitFixtureDate(todayInLondon());
const tomorrow = tomorrowInLondon();
const cinemas = LIMIT_FIXTURE.cinemas;

const cards = (page: Page) => page.locator("main ol > li article");
const titles = (page: Page) =>
  page.locator("main ol > li h3").allTextContents();
/** Film slugs on the page (titles can repeat: the twins). */
const slugs = (page: Page) =>
  page
    .locator("main ol > li h3 a")
    .evaluateAll((as) =>
      as.map((a) => (a.getAttribute("href") ?? "").split(/[?#]/)[0]),
    );
const card = (page: Page, title: string) =>
  page.locator("main ol > li").filter({
    has: page.getByRole("heading", { level: 3, name: title, exact: true }),
  });
/** Cinema names linked from a card, in order. */
const cinemaNames = (scope: ReturnType<typeof card>) =>
  scope.locator("a[href^='/cinemas/']").allTextContents();
const pages = (page: Page) => page.getByRole("navigation", { name: "Pages" });
/** "Showing 1–20 of 39 films" → 39 */
async function totalFilms(page: Page): Promise<number> {
  const text = await pages(page)
    .getByText(/^Showing /)
    .textContent();
  return Number(text?.match(/of (\d+) films/)?.[1]);
}

test.describe("pagination", () => {
  test("20 films per page, most screenings first; pages keep the filters", async ({
    page,
  }) => {
    await page.goto(`/?date=${day}&time=evening`);
    await expect(cards(page)).toHaveCount(20);
    // The limit film has 21 matching screenings: the most.
    expect((await titles(page))[0]).toBe("Limit Test Film");
    const total = await totalFilms(page);
    expect(total).toBeGreaterThan(20);
    await expect(
      pages(page).getByText(`Showing 1–20 of ${total} films`),
    ).toBeVisible();
    // The results line counts every film, not just this page's.
    await expect(
      page.getByText(new RegExp(`^${total} films · \\d+ showtimes$`)),
    ).toBeVisible();

    const page1 = await slugs(page);
    await pages(page).getByRole("link", { name: "Next page" }).click();
    await expect(page).toHaveURL(`/?date=${day}&time=evening&page=2`);
    await expect(
      pages(page).getByRole("link", { name: "Page 2" }),
    ).toHaveAttribute("aria-current", "page");
    const page2 = await slugs(page);
    expect(page2).toHaveLength(total - 20);
    // No film on both pages, none missing.
    expect(new Set([...page1, ...page2]).size).toBe(total);

    await pages(page).getByRole("link", { name: "Previous page" }).click();
    await expect(page).toHaveURL(`/?date=${day}&time=evening`);
    expect(await slugs(page)).toEqual(page1); // the same order again
  });

  test("ties: by title, then a stable identifier", async ({ page }) => {
    await page.goto(`/?date=${day}&area=south-west`);
    // South West: only the fixture. Limit film (21), then the 18 one-
    // screening films by title; the two "Twin Test Film" by id.
    expect(await titles(page)).toEqual([
      "Limit Test Film",
      ...PAGING_FIXTURE.films.map((f) => f.title),
    ]);
    const twins = await page
      .locator("main ol > li")
      .filter({ hasText: "Twin Test Film" })
      .locator("h3 a")
      .evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(twins.map((h) => h?.split(/[?#]/)[0])).toEqual([
      "/films/e2e-twin-a",
      "/films/e2e-twin-b",
    ]);
    await expect(pages(page)).toHaveCount(0); // one page: no page links
  });

  test("a page past the last one redirects to page 1", async ({ page }) => {
    await page.goto(`/?date=${day}&time=evening&page=9`);
    await expect(page).toHaveURL(`/?date=${day}&time=evening`);
  });
});

test.describe("cinemas in a card", () => {
  test("at most 6, by screenings then name; the rest load in place", async ({
    page,
  }) => {
    await page.goto(`/?date=${day}&area=south-west&time=evening`);
    const limit = card(page, "Limit Test Film");
    expect(await cinemaNames(limit)).toEqual(
      cinemas.slice(0, 6).map((c) => c.name),
    );
    const requests: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/whats-on/cinemas")) requests.push(r.url());
    });
    await limit
      .getByRole("button", { name: "Show all cinemas (15 more)" })
      .click();
    await expect(limit.locator("a[href^='/cinemas/']")).toHaveCount(21);
    expect(await cinemaNames(limit)).toEqual(cinemas.map((c) => c.name));
    // Same date and filters; focus on the first added cinema; announced.
    expect(new URL(requests[0]).search).toBe(
      `?film=e2e-limit-test-film&date=${day}&area=south-west&time=evening`,
    );
    await expect(
      limit.getByRole("link", { name: cinemas[6].name, exact: true }),
    ).toBeFocused();
    await expect(limit.getByText("15 more cinemas added")).toBeAttached();
    await expect(limit.getByRole("button", { name: /Show all/ })).toHaveCount(
      0,
    );
    await expect(page).toHaveURL(`/?date=${day}&area=south-west&time=evening`);
    // Loaded cinemas link to their pages with the date and time.
    await expect(
      limit.getByRole("link", { name: cinemas[20].name, exact: true }),
    ).toHaveAttribute(
      "href",
      `/cinemas/${cinemas[20].slug}?date=${day}&time=evening`,
    );
  });

  test("explicitly selected cinemas are all shown, without a limit", async ({
    page,
  }) => {
    const selected = cinemas
      .slice(0, 10)
      .map((c) => c.slug)
      .sort();
    await page.goto(
      `/?date=${day}${selected.map((s) => `&cinema=${s}`).join("")}`,
    );
    const limit = card(page, "Limit Test Film");
    await expect(limit.locator("a[href^='/cinemas/']")).toHaveCount(10);
    await expect(limit.getByRole("button", { name: /Show all/ })).toHaveCount(
      0,
    );
  });

  test("no button when nothing is hidden", async ({ page }) => {
    // Seed: Dune is at 4 cinemas tomorrow.
    await page.goto(`/?date=${tomorrow}`);
    await expect(
      card(page, "Dune: Part Two").getByRole("button", { name: /Show all/ }),
    ).toHaveCount(0);
  });

  test("keyboard: Tab to the button, Enter loads, focus moves on", async ({
    page,
  }) => {
    await page.goto(`/?date=${day}&area=south-west`);
    const button = card(page, "Limit Test Film").getByRole("button", {
      name: /Show all cinemas/,
    });
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(
      card(page, "Limit Test Film").getByRole("link", {
        name: cinemas[6].name,
        exact: true,
      }),
    ).toBeFocused();
  });

  test("accessibility: page 2, and a card after loading", async ({
    page,
  }, testInfo) => {
    await page.goto(`/?date=${day}&time=evening&page=2`);
    expect(await seriousA11yViolations(page, testInfo)).toEqual([]);
    await page.goto(`/?date=${day}&area=south-west`);
    await card(page, "Limit Test Film")
      .getByRole("button", { name: /Show all cinemas/ })
      .click();
    await expect(
      card(page, "Limit Test Film").locator("a[href^='/cinemas/']"),
    ).toHaveCount(21);
    expect(await seriousA11yViolations(page, testInfo)).toEqual([]);
  });
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test("pages and Show all cinemas work", async ({ page }) => {
    await page.goto(`/?date=${day}&time=evening`);
    await pages(page).getByRole("link", { name: "Page 2" }).click();
    await expect(page).toHaveURL(`/?date=${day}&time=evening&page=2`);
    await page.goto(`/?date=${day}&area=south-west`);
    await card(page, "Limit Test Film")
      .getByRole("button", { name: /Show all cinemas/ })
      .click();
    await expect(
      card(page, "Limit Test Film").locator("a[href^='/cinemas/']"),
    ).toHaveCount(21);
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("page links are plain links that keep the filters", async ({ page }) => {
    await page.goto(`/?date=${day}&time=evening`);
    await pages(page).getByRole("link", { name: "Page 2" }).click();
    expect(new URL(page.url()).search).toBe(`?date=${day}&time=evening&page=2`);
  });

  test("Show all cinemas links to the film's page with the date and filters", async ({
    page,
  }) => {
    await page.goto(`/?date=${day}&area=south-west&time=evening`);
    await card(page, "Limit Test Film")
      .getByRole("link", { name: "Show all cinemas (15 more)" })
      .click();
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(
      `/films/e2e-limit-test-film?date=${day}&area=south-west&time=evening`,
    );
    // The film page lists every matching cinema, 15 per page (Stage 8).
    await expect(
      page.locator("main a[href^='https://example.com/book']"),
    ).toHaveCount(15);
    await expect(
      page
        .getByRole("navigation", { name: "Pages" })
        .getByText("Showing 1–15 of 21 cinemas"),
    ).toBeVisible();
  });
});
