import { expect, type Page, test } from "./test";
import { farFixtureDate, LIMIT_FIXTURE, limitFixtureDate } from "./fixtures";
import { londonDayFromToday, todayInLondon } from "./helpers";

/**
 * Stage 6: the seven-day browsing window (docs/plans/ui-performance.md).
 * Every page with dates offers today and the following six days (London
 * time), as plain links that keep the filters. Nothing beyond them.
 *
 * Test data: seed screenings every day of the week; the first test cinema
 * (e2e/fixtures.ts) screens 3 days ahead (inside the window) and 300 days
 * ahead (stored, but outside it).
 */
const today = todayInLondon();
const tomorrow = londonDayFromToday(1);
const lastDay = londonDayFromToday(6);
const far = farFixtureDate(today);
const [test01] = LIMIT_FIXTURE.cinemas;
const fixtureDay = limitFixtureDate(today); // today + 3

/** "Wed 16 Dec", as the empty state writes dates. */
const short = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`);
  const fmt = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o }).format(d);
  return `${fmt({ weekday: "short" })} ${fmt({ day: "numeric", month: "short" })}`;
};

const dateNav = (page: Page) =>
  page.getByRole("navigation", { name: "Choose a date" });
/** The visible day links (desktop and mobile each render a set). */
const dayLinks = (page: Page) =>
  dateNav(page).getByRole("link").locator("visible=true");
const selectedDay = (page: Page) =>
  dateNav(page).locator('[aria-current="date"]').locator("visible=true");
const query = (page: Page) => new URL(page.url()).search;

test.describe("the seven-day window, with JavaScript (desktop)", () => {
  test("today (London) is the default; seven days and nothing else", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(selectedDay(page)).toContainText("Today");
    await expect(dayLinks(page)).toHaveCount(7);
    await expect(dayLinks(page).first()).toHaveAccessibleName(/^Today /);
    await expect(dayLinks(page).nth(1)).toHaveAccessibleName(/^Tomorrow /);
    await expect(dayLinks(page).last()).toHaveAttribute(
      "href",
      `/?date=${lastDay}`,
    );
    // No calendar, no "More dates", no way beyond the window.
    await expect(page.getByRole("button", { name: /More dates/ })).toHaveCount(
      0,
    );
    await expect(page.locator('input[type="date"]')).toHaveCount(0);
  });

  test("every day link keeps every filter", async ({ page }) => {
    const filters = "q=dune&area=central&cinema=vue-islington&time=evening";
    await page.goto(`/?date=${tomorrow}&${filters}`);
    const hrefs = await dayLinks(page).evaluateAll((as) =>
      as.map((a) => a.getAttribute("href")),
    );
    expect(hrefs).toEqual(
      Array.from({ length: 7 }, (_, i) =>
        i === 0 ? `/?${filters}` : `/?date=${londonDayFromToday(i)}&${filters}`,
      ),
    );
    await dayLinks(page).last().click();
    await expect(page).toHaveURL(`/?date=${lastDay}&${filters}`);
  });

  test("keyboard: the days are reachable and Enter opens one", async ({
    page,
  }) => {
    await page.goto(`/?area=central`);
    await dayLinks(page).nth(2).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(
      `/?date=${londonDayFromToday(2)}&area=central`,
    );
    await expect(selectedDay(page)).toHaveAttribute(
      "href",
      `/?date=${londonDayFromToday(2)}&area=central`,
    );
  });
});

test.describe("window boundaries (canonical redirects)", () => {
  test("the last day (today + 6) is selectable", async ({ page }) => {
    const response = await page.goto(`/?date=${lastDay}&area=central`);
    expect(response?.request().redirectedFrom()).toBeNull();
    await expect(selectedDay(page)).toHaveAttribute(
      "href",
      `/?date=${lastDay}&area=central`,
    );
  });

  for (const [label, date] of [
    ["today + 7", londonDayFromToday(7)],
    ["a stored screening's date 300 days ahead", far],
    ["yesterday", londonDayFromToday(-1)],
    ["an impossible date", "2026-02-30"],
  ] as const) {
    test(`${label} falls back to today, keeping the filters`, async ({
      page,
    }) => {
      const response = await page.goto(`/?date=${date}&area=central`);
      expect(response?.status()).toBe(200);
      await expect(page).toHaveURL("/?area=central");
    });
  }

  test("film and cinema pages share the window", async ({ page }) => {
    await page.goto(`/cinemas/${test01.slug}?date=${far}`);
    await expect(page).toHaveURL(`/cinemas/${test01.slug}`);
    await page.goto(`/films/e2e-limit-test-film?date=${far}`);
    await expect(page).toHaveURL("/films/e2e-limit-test-film");
    await page.goto(`/cinemas/vue-islington?date=${lastDay}&time=evening`);
    await expect(page).toHaveURL(
      `/cinemas/vue-islington?date=${lastDay}&time=evening`,
    );
  });
});

test.describe("empty days suggest only dates in the window", () => {
  test("the next matching date in the window, keeping the filters", async ({
    page,
  }) => {
    await page.goto(`/?date=${tomorrow}&cinema=${test01.slug}`);
    await expect(page).toHaveURL(`/?date=${tomorrow}&cinema=${test01.slug}`); // no jump
    await page
      .getByRole("link", { name: `Next screenings: ${short(fixtureDay)}` })
      .click();
    await expect(page).toHaveURL(`/?date=${fixtureDay}&cinema=${test01.slug}`);
  });

  test("a screening beyond the window is never offered", async ({ page }) => {
    // After its day-3 screening, test cinema 01's next one is 300 days ahead.
    const afterFixture = londonDayFromToday(4);
    await page.goto(`/?date=${afterFixture}&cinema=${test01.slug}`);
    await expect(
      page.getByText("No later day in the next 7 days matches them either."),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /^Next screenings/ }),
    ).toHaveCount(0);

    await page.goto(`/cinemas/${test01.slug}?date=${afterFixture}`);
    await expect(
      page.getByText(
        `${test01.name} has no other screenings in the next 7 days.`,
      ),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /^See / })).toHaveCount(0);
  });

  test("cinema page with a filter: the next matching date in the window", async ({
    page,
  }) => {
    await page.goto(`/cinemas/${test01.slug}?date=${tomorrow}&time=evening`);
    await page
      .getByRole("link", { name: `Next screenings: ${short(fixtureDay)}` })
      .click();
    await expect(page).toHaveURL(
      `/cinemas/${test01.slug}?date=${fixtureDay}&time=evening`,
    );
  });
});

test.describe("film pages and the films list", () => {
  test("a film page offers only the window's days; later ones never appear", async ({
    page,
  }) => {
    await page.goto(`/films/e2e-limit-test-film?date=${fixtureDay}`);
    await expect(dayLinks(page)).toHaveCount(7);
    await expect(
      page.getByText(
        `${LIMIT_FIXTURE.cinemas.length} cinemas · ${LIMIT_FIXTURE.cinemas.length} showtimes · on 1 of the next 7 days`,
      ),
    ).toBeVisible();
    // The far screening (300 days ahead) is stored but never offered.
    await page.goto(`/films/e2e-limit-test-film?date=${far}`);
    await expect(page).toHaveURL("/films/e2e-limit-test-film");
  });

  test("the films list shows films on in the window", async ({ page }) => {
    await page.goto("/films?q=limit");
    await expect(
      page.getByRole("link", { name: /Limit Test Film/ }).first(),
    ).toBeVisible();
  });
});

test.describe("mobile, with JavaScript", () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test("a swipeable row of seven days, selected day in view", async ({
    page,
  }) => {
    await page.goto(`/?date=${lastDay}&area=central`);
    await expect(dayLinks(page)).toHaveCount(7);
    await expect(selectedDay(page)).toBeInViewport();
    await dayLinks(page).first().click();
    await expect(page).toHaveURL("/?area=central");
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  for (const [name, viewport] of [
    ["desktop", { width: 1280, height: 800 }],
    ["mobile", { width: 375, height: 800 }],
  ] as const) {
    test(`${name}: the days are plain links that keep the filters`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto(`/cinemas/vue-islington?date=${tomorrow}&format=imax`);
      await expect(dayLinks(page)).toHaveCount(7);
      await dayLinks(page).nth(2).click();
      expect(new URL(page.url()).pathname + query(page)).toBe(
        `/cinemas/vue-islington?date=${londonDayFromToday(2)}&format=imax`,
      );
    });
  }
});
