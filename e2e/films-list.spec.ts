import { expect, type Page, test } from "./test";
import { FILMS_LIST_FIXTURE, PAGING_FIXTURE } from "./fixtures";
import { hasHorizontalOverflow, seriousA11yViolations } from "./helpers";
import { sortableTitle } from "../src/domain/films-list";

/**
 * Stage 9: the Films list, 48 per page (docs/plans/ui-performance.md).
 *
 * The list covers the whole seven-day window from now, so how many seed
 * films it has depends on the weekday and the time (weekday-only seed films
 * drop out late in the evening). These tests never assume a total for the
 * unfiltered list: they read it from the page. The fixtures (e2e/fixtures.ts)
 * make sure there are always more than 48 films, and give a search with a
 * fixed result: "test film" matches exactly 49 fixture films, two to five
 * days ahead (30 Films List, 16 Paging, 2 Twin and the Limit Test Film).
 */
const SEARCH = "test film";
const SEARCH_TOTAL = 49;

const cards = (page: Page) => page.locator("main ul > li article");
const pages = (page: Page) => page.getByRole("navigation", { name: "Pages" });
/** Each card's title link: [title, href]. */
const cardLinks = (page: Page) =>
  page
    .locator("main ul > li article h3 a")
    .evaluateAll((as) =>
      as.map((a) => [a.textContent ?? "", a.getAttribute("href") ?? ""]),
    );
/** "Showing 1–48 of 57 films" → 57 */
async function totalFilms(page: Page): Promise<number> {
  const text = await pages(page)
    .getByText(/^Showing /)
    .textContent();
  return Number(text?.match(/of (\d+) films/)?.[1]);
}

/** The app's title order (src/domain/films-list.ts), without the id. */
const collator = new Intl.Collator("en-GB", {
  sensitivity: "base",
  numeric: true,
});
const compareTitles = (a: string, b: string) =>
  collator.compare(sortableTitle(a), sortableTitle(b)) ||
  collator.compare(a, b);

test.describe("48 films per page", () => {
  test("every film exactly once across the pages, in title order", async ({
    page,
  }) => {
    await page.goto("/films");
    await expect(cards(page)).toHaveCount(48);
    const total = await totalFilms(page);
    expect(total).toBeGreaterThan(48);
    await expect(
      pages(page).getByText(`Showing 1–48 of ${total} films`),
    ).toBeVisible();
    // The results line counts every film, not just this page's.
    await expect(page.getByText(`${total} films showing`)).toBeVisible();

    // Follow "Next" to the last page, collecting every card.
    const seen: string[][] = [...(await cardLinks(page))];
    let pageNumber = 1;
    while (await pages(page).getByRole("link", { name: "Next page" }).count()) {
      await pages(page).getByRole("link", { name: "Next page" }).click();
      pageNumber += 1;
      await expect(page).toHaveURL(`/films?page=${pageNumber}`);
      const onPage = await cardLinks(page);
      expect(onPage.length).toBe(Math.min(48, total - seen.length));
      seen.push(...onPage);
    }
    expect(pageNumber).toBe(Math.ceil(total / 48));
    expect(seen).toHaveLength(total);

    const hrefs = seen.map(([, href]) => href);
    expect(new Set(hrefs).size).toBe(total);
    // Card links are unchanged: the film's page, no date (it defaults to
    // today).
    for (const href of hrefs) expect(href).toMatch(/^\/films\/[a-z0-9-]+$/);
    for (const film of FILMS_LIST_FIXTURE.films) {
      expect(hrefs).toContain(`/films/${film.slug}`);
    }
    // Title order across the page boundaries.
    const titles = seen.map(([title]) => title);
    for (let i = 1; i < titles.length; i++) {
      expect(
        compareTitles(titles[i - 1], titles[i]),
        `${titles[i - 1]} before ${titles[i]}`,
      ).toBeLessThanOrEqual(0);
    }
  });

  test("a search has its own pages; identical titles in a fixed order", async ({
    page,
  }) => {
    await page.goto(`/films?q=${encodeURIComponent(SEARCH)}`);
    await expect(
      page.getByText(`${SEARCH_TOTAL} films match “${SEARCH}”`),
    ).toBeVisible();
    await expect(cards(page)).toHaveCount(48);
    await expect(
      pages(page).getByText(`Showing 1–48 of ${SEARCH_TOTAL} films`),
    ).toBeVisible();
    // The twins ("Twin Test Film" twice) are 48th and 49th: the one stored
    // first (e2e-twin-a) ends page 1, the other is alone on page 2.
    const [twinA, twinB] = PAGING_FIXTURE.films.slice(-2);
    expect((await cardLinks(page)).at(-1)).toEqual([
      twinA.title,
      `/films/${twinA.slug}`,
    ]);

    await pages(page).getByRole("link", { name: "Page 2" }).click();
    await expect(page).toHaveURL("/films?q=test+film&page=2");
    expect(await cardLinks(page)).toEqual([
      [twinB.title, `/films/${twinB.slug}`],
    ]);
    await expect(
      pages(page).getByText(`Showing 49–49 of ${SEARCH_TOTAL} films`),
    ).toBeVisible();
    await expect(
      pages(page).getByRole("link", { name: "Page 1" }),
    ).toHaveAttribute("href", "/films?q=test+film");
    // The search box still shows the search.
    await expect(
      page.getByRole("searchbox", { name: "Search films by title" }),
    ).toHaveValue(SEARCH);
  });

  test("a new search starts at page 1; Clear search goes back to all films", async ({
    page,
  }) => {
    await page.goto("/films?q=test+film&page=2");
    const search = page.getByRole("searchbox", {
      name: "Search films by title",
    });
    await search.fill("  films   list ");
    await search.press("Enter");
    await expect(page).toHaveURL("/films?q=films+list");
    await expect(cards(page)).toHaveCount(FILMS_LIST_FIXTURE.films.length);
    // One page: no page links.
    await expect(pages(page)).toHaveCount(0);
    await page.getByRole("link", { name: "Clear search" }).click();
    await expect(page).toHaveURL("/films");
    await expect(cards(page)).toHaveCount(48);
  });

  test("the search is title-only, and an empty result says so", async ({
    page,
  }) => {
    // Test Cinema 21 shows all 30 Films List films, but it's not a title.
    await page.goto("/films?q=Test+Cinema+21");
    await expect(
      page.getByText("No films match your search", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("0 films match “Test Cinema 21”"),
    ).toBeVisible();
    await expect(cards(page)).toHaveCount(0);
    await expect(pages(page)).toHaveCount(0);
  });
});

test.describe("URLs", () => {
  for (const [from, to] of [
    ["/films?page=1", "/films"],
    ["/films?page=0", "/films"],
    ["/films?page=abc", "/films"],
    ["/films?page=2.5", "/films"],
    ["/films?q=", "/films"],
    ["/films?q=%20%20", "/films"],
    ["/films?date=2030-01-01&area=central", "/films"],
    ["/films?page=2&q=test+film", "/films?q=test+film&page=2"],
    ["/films?q=%20test%20%20film%20", "/films?q=test+film"],
    // Past the last page: page 1 of the same search.
    ["/films?page=999", "/films"],
    ["/films?q=test+film&page=3", "/films?q=test+film"],
    // UTM parameters are kept.
    ["/films?page=1&utm_source=news", "/films?utm_source=news"],
    [
      "/films?utm_source=news&q=test+film&page=99",
      "/films?q=test+film&utm_source=news",
    ],
  ] as const) {
    test(`${from} → ${to}`, async ({ page }) => {
      const response = await page.goto(from);
      expect(response?.status()).toBe(200);
      await expect(page).toHaveURL(to);
    });
  }

  test("search results and later pages aren't indexed; links are followed", async ({
    page,
  }) => {
    const robots = page.locator('meta[name="robots"]');
    await page.goto("/films");
    await expect(robots).toHaveCount(0);
    for (const path of ["/films?q=test+film", "/films?page=2"]) {
      await page.goto(path);
      await expect(robots).toHaveAttribute("content", "noindex, follow");
    }
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the search form and the page links work", async ({ page }) => {
    await page.goto("/films");
    const search = page.getByRole("searchbox", {
      name: "Search films by title",
    });
    await search.fill(SEARCH);
    await search.press("Enter");
    await expect(page).toHaveURL("/films?q=test+film");
    await expect(cards(page)).toHaveCount(48);
    await pages(page).getByRole("link", { name: "Next page" }).click();
    await expect(page).toHaveURL("/films?q=test+film&page=2");
    await expect(cards(page)).toHaveCount(1);
    // An empty search is all films (via the canonical redirect).
    await page
      .getByRole("searchbox", { name: "Search films by title" })
      .fill("");
    await page
      .getByRole("searchbox", { name: "Search films by title" })
      .press("Enter");
    await expect(page).toHaveURL("/films");
  });
});

test("keyboard: the page links are reachable, with a visible focus outline", async ({
  page,
}) => {
  await page.goto("/films?q=test+film");
  const next = pages(page).getByRole("link", { name: "Next page" });
  let reached = false;
  for (let i = 0; i < 150 && !reached; i++) {
    await page.keyboard.press("Tab");
    reached = await next.evaluate((a) => a === document.activeElement);
  }
  expect(reached).toBe(true);
  const outline = await next.evaluate((a) => {
    const style = getComputedStyle(a);
    return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) };
  });
  expect(outline.style).not.toBe("none");
  expect(outline.width).toBeGreaterThan(0);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/films?q=test+film&page=2");
});

for (const width of [320, 375, 768, 1280]) {
  test(`no horizontal overflow at ${width}px (pages and search)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      "/films?page=2",
      "/films?q=test+film",
      "/films?q=test+film&page=2",
    ]) {
      await page.goto(path);
      expect(await hasHorizontalOverflow(page), `${path} at ${width}px`).toBe(
        false,
      );
    }
  });
}

for (const [name, path] of [
  ["page 1", "/films"],
  ["page 2", "/films?page=2"],
  ["a search with pages", "/films?q=test+film"],
  ["a search with no results", "/films?q=no+such+film"],
] as const) {
  test(`Films list, ${name}: no serious or critical accessibility violations`, async ({
    page,
  }, testInfo) => {
    await page.goto(path);
    expect(await seriousA11yViolations(page, testInfo)).toEqual([]);
  });
}
