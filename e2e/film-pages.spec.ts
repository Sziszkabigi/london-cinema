import { expect, type Page, test } from "./test";
import { LIMIT_FIXTURE, limitFixtureDate } from "./fixtures";
import {
  londonDayFromToday,
  seriousA11yViolations,
  todayInLondon,
} from "./helpers";

/**
 * Stage 8: film pages, one date at a time (docs/plans/ui-performance.md).
 *
 * Test data never depends on the weekday or the time of day (e2e/README.md):
 * - the limit fixture film: 21 test cinemas, one 20:00 screening each, only
 *   on the fixture day (today + 3);
 * - daily seed screenings of Dune tomorrow: Cineworld Leicester Square 3
 *   (the most on any weekday), Vue Islington, Everyman King's Cross and
 *   ODEON Luxe Leicester Square 2 or more.
 */
const day = limitFixtureDate(todayInLondon());
const tomorrow = londonDayFromToday(1);
const cinemas = LIMIT_FIXTURE.cinemas;
const limitFilm = "/films/e2e-limit-test-film";

const rows = (page: Page) => page.locator("main a[href^='/cinemas/']");
const cinemaNames = (page: Page) => rows(page).allTextContents();
const pages = (page: Page) => page.getByRole("navigation", { name: "Pages" });
const dateNav = (page: Page) =>
  page.getByRole("navigation", { name: "Choose a date" });
const short = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`);
  const fmt = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o }).format(d);
  return `${fmt({ weekday: "short" })} ${fmt({ day: "numeric", month: "short" })}`;
};

test.describe("one date at a time", () => {
  test("today (London) by default, with the seven-day selector", async ({
    page,
  }) => {
    await page.goto(limitFilm);
    await expect(
      dateNav(page).locator('[aria-current="date"]').locator("visible=true"),
    ).toContainText("Today");
    await expect(
      dateNav(page).getByRole("link").locator("visible=true"),
    ).toHaveCount(7);
    await expect(
      page.getByRole("heading", { level: 2, name: /^Today/ }),
    ).toBeVisible();
  });

  test("an empty date offers the next one in the window, without jumping", async ({
    page,
  }) => {
    await page.goto(`${limitFilm}?date=${tomorrow}`);
    await expect(page).toHaveURL(`${limitFilm}?date=${tomorrow}`);
    await expect(
      page.getByText(`Nothing on ${short(tomorrow)}`, { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("link", { name: `Next screenings: ${short(day)}` })
      .click();
    await expect(page).toHaveURL(`${limitFilm}?date=${day}`);
    await expect(rows(page)).toHaveCount(15);
  });

  test("with filters: the next matching date keeps them; Show all keeps the date", async ({
    page,
  }) => {
    await page.goto(
      `${limitFilm}?date=${tomorrow}&area=south-west&time=evening`,
    );
    await expect(
      page.getByText("No screenings match your filters", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("link", { name: `Next screenings: ${short(day)}` })
      .click();
    await expect(page).toHaveURL(
      `${limitFilm}?date=${day}&area=south-west&time=evening`,
    );
    // Nothing ever matches: the existing recovery option.
    await page.goto(`${limitFilm}?date=${day}&time=morning`);
    await expect(
      page.getByText(
        "Limit Test Film has no screenings in the next 7 days with the selected filters.",
      ),
    ).toBeVisible();
    await page.getByRole("link", { name: "Show all screenings" }).click();
    await expect(page).toHaveURL(`${limitFilm}?date=${day}`);
  });

  test("after the film's last day in the window: no next link, no jump", async ({
    page,
  }) => {
    // The fixture film screens only on day + 3; this is day + 5.
    const later = londonDayFromToday(5);
    await page.goto(`${limitFilm}?date=${later}`);
    await expect(page).toHaveURL(`${limitFilm}?date=${later}`);
    await expect(
      page.getByText("No later day in the next 7 days has screenings."),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /^Next screenings/ }),
    ).toHaveCount(0);
    // The way back to What's on that day is still there.
    await expect(
      page.getByRole("link", { name: /All films on this day/ }),
    ).toHaveAttribute("href", `/?date=${later}`);
  });

  test("from What's on: the date and compatible filters, no page", async ({
    page,
  }) => {
    await page.goto(`/?date=${day}&area=south-west&time=evening&page=1`);
    await page
      .getByRole("heading", { level: 3, name: "Limit Test Film" })
      .getByRole("link")
      .click();
    await expect(page).toHaveURL(
      `${limitFilm}?date=${day}&area=south-west&time=evening`,
    );
    await expect(
      page.getByText("21 cinemas · 21 showtimes · on 1 of the next 7 days"),
    ).toBeVisible();
  });
});

test.describe("cinemas: order and pages", () => {
  test("most screenings first, then name", async ({ page }) => {
    await page.goto(`/films/dune-part-two-2024?date=${tomorrow}`);
    // Count each cinema's showtimes as shown, and check the order.
    const counts = await page.locator("main .venue-row").evaluateAll((rows) =>
      rows.map((row) => ({
        name: row.querySelector("a[href^='/cinemas/']")?.textContent ?? "",
        // Every screening counts, bookable or sold out.
        times: row.querySelectorAll("ul.showtimes > li").length,
      })),
    );
    expect(counts[0].name).toBe("Cineworld Leicester Square");
    const sorted = [...counts].sort(
      (a, b) => b.times - a.times || a.name.localeCompare(b.name, "en-GB"),
    );
    expect(counts).toEqual(sorted);
  });

  test("15 per page; pages keep the filters; a date change starts at page 1", async ({
    page,
  }) => {
    await page.goto(`${limitFilm}?date=${day}&area=south-west&time=evening`);
    expect(await cinemaNames(page)).toEqual(
      cinemas.slice(0, 15).map((c) => c.name),
    );
    await expect(
      pages(page).getByText("Showing 1–15 of 21 cinemas"),
    ).toBeVisible();
    await pages(page).getByRole("link", { name: "Next page" }).click();
    await expect(page).toHaveURL(
      `${limitFilm}?date=${day}&area=south-west&time=evening&page=2`,
    );
    expect(await cinemaNames(page)).toEqual(
      cinemas.slice(15).map((c) => c.name),
    );
    // The counts cover the whole day, not just this page.
    await expect(
      page.getByText("21 cinemas · 21 showtimes · on 1 of the next 7 days"),
    ).toBeVisible();
    // Another date: same filters, page 1.
    await dateNav(page)
      .getByRole("link")
      .locator("visible=true")
      .first()
      .click();
    await expect(page).toHaveURL(`${limitFilm}?area=south-west&time=evening`);
  });

  test("selected cinemas: all of them, without the 15 limit", async ({
    page,
  }) => {
    const selected = cinemas
      .slice(0, 17)
      .map((c) => c.slug)
      .sort();
    await page.goto(
      `${limitFilm}?date=${day}${selected.map((s) => `&cinema=${s}`).join("")}`,
    );
    await expect(rows(page)).toHaveCount(17);
    await expect(pages(page)).toHaveCount(0);
  });

  test("a page past the last one redirects to page 1", async ({ page }) => {
    await page.goto(`${limitFilm}?date=${day}&page=7`);
    await expect(page).toHaveURL(`${limitFilm}?date=${day}`);
  });

  test("removing a chip resets the page", async ({ page }) => {
    await page.goto(`${limitFilm}?date=${day}&area=south-west&page=2`);
    await page.getByRole("link", { name: "Remove South West" }).click();
    await expect(page).toHaveURL(`${limitFilm}?date=${day}`);
  });

  test("accessibility: a page of cinemas, page 2 and an empty date", async ({
    page,
  }, testInfo) => {
    for (const url of [
      `${limitFilm}?date=${day}`,
      `${limitFilm}?date=${day}&page=2`,
      `${limitFilm}?date=${tomorrow}`,
    ]) {
      await page.goto(url);
      expect(await seriousA11yViolations(page, testInfo), url).toEqual([]);
    }
  });
});

const menu = (page: Page, label: "Area" | "Cinema") =>
  page.locator("summary").filter({ hasText: new RegExp(`^${label}, `) });

test.describe("filters on film pages (Area → Cinema → Time → Format)", () => {
  test("the same controls as What's on, in the same order", async ({
    page,
  }) => {
    await page.goto(`${limitFilm}?date=${day}`);
    const form = page.getByRole("form", { name: "Filter screenings" });
    await expect(form).toHaveAttribute("action", limitFilm);
    const labels = await form
      .locator("summary, label[for]")
      .evaluateAll((els) =>
        els
          .map((el) =>
            el.tagName === "SUMMARY"
              ? (el.textContent ?? "").split(",")[0]
              : (el.textContent ?? ""),
          )
          .filter((t) => ["Area", "Cinema", "Time", "Format"].includes(t)),
      );
    expect(labels).toEqual(["Area", "Cinema", "Time", "Format"]);
  });

  test("cinema choices: this film's cinemas that day, limited by area", async ({
    page,
  }) => {
    // Tomorrow the fixture film isn't on: no test cinema is offered, but the
    // seed's cinemas showing other films aren't either.
    await page.goto(`${limitFilm}?date=${day}`);
    await menu(page, "Cinema").click();
    await expect(
      page.locator("details[open] input[name='cinema']"),
    ).toHaveCount(cinemas.length);
    await expect(
      page.getByRole("checkbox", { name: "Vue Islington" }),
    ).toHaveCount(0);
    // Dune tomorrow: the seed's cinemas, and an area narrows them.
    await page.goto(
      `/films/dune-part-two-2024?date=${tomorrow}&area=south-west`,
    );
    await menu(page, "Cinema").click();
    await expect(
      page.locator("details[open] input[name='cinema']"),
    ).toHaveCount(0);
  });

  test("a filter change keeps the date and goes back to page 1", async ({
    page,
  }) => {
    await page.goto(`${limitFilm}?date=${day}&page=2`);
    await page.getByLabel("Time", { exact: true }).selectOption("evening");
    await expect(page).toHaveURL(`${limitFilm}?date=${day}&time=evening`);
    await menu(page, "Cinema").click();
    await page.getByRole("checkbox", { name: cinemas[20].name }).check();
    await expect(page).toHaveURL(
      `${limitFilm}?date=${day}&cinema=${cinemas[20].slug}&time=evening`,
    );
    expect(await cinemaNames(page)).toEqual([cinemas[20].name]);
  });

  test("at most 20 selected cinemas; all selected ones are listed", async ({
    page,
  }) => {
    const nineteen = cinemas
      .slice(0, 19)
      .map((c) => c.slug)
      .sort();
    await page.goto(
      `${limitFilm}?date=${day}${nineteen.map((s) => `&cinema=${s}`).join("")}`,
    );
    await expect(rows(page)).toHaveCount(19); // no 15-per-page limit
    await menu(page, "Cinema").click();
    await page.getByRole("checkbox", { name: cinemas[19].name }).check();
    await expect(
      page.getByRole("checkbox", { name: cinemas[20].name }),
    ).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(rows(page)).toHaveCount(20);
    await expect(pages(page)).toHaveCount(0);
  });

  test("filters that match nothing: the empty states keep their ways out", async ({
    page,
  }) => {
    await page.goto(`${limitFilm}?date=${day}`);
    await page.getByLabel("Time", { exact: true }).selectOption("morning");
    await expect(page).toHaveURL(`${limitFilm}?date=${day}&time=morning`);
    await expect(
      page.getByText("No screenings match your filters", { exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Show all screenings" }).click();
    await expect(page).toHaveURL(`${limitFilm}?date=${day}`);
  });

  test("changes made before the page is ready are applied once it is", async ({
    page,
  }) => {
    let release = () => {};
    const ready = new Promise<void>((resolve) => (release = resolve));
    await page.route(/\/_next\/static\/.*\.js(\?|$)/, async (route) => {
      await ready;
      await route.continue();
    });
    await page.goto(`${limitFilm}?date=${day}&page=2`, { waitUntil: "commit" });
    const time = page.getByLabel("Time", { exact: true });
    await expect(time).toBeVisible();
    await time.selectOption("evening");
    release();
    await expect(page).toHaveURL(`${limitFilm}?date=${day}&time=evening`);
  });

  test("accessibility: a film page with the Cinema menu open", async ({
    page,
  }, testInfo) => {
    await page.goto(`${limitFilm}?date=${day}&area=south-west`);
    await menu(page, "Cinema").click();
    expect(await seriousA11yViolations(page, testInfo)).toEqual([]);
  });
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test("dates and pages work", async ({ page }) => {
    await page.goto(`${limitFilm}?date=${tomorrow}`);
    await dateNav(page)
      .getByRole("link", { name: new RegExp(`^${short(day).split(" ")[0]}`) })
      .locator("visible=true")
      .click();
    await expect(page).toHaveURL(`${limitFilm}?date=${day}`);
    await pages(page).getByRole("link", { name: "Page 2" }).click();
    await expect(page).toHaveURL(`${limitFilm}?date=${day}&page=2`);
    await expect(rows(page)).toHaveCount(6);
  });

  test("filters apply with Show results and keep the date", async ({
    page,
  }) => {
    await page.goto(`${limitFilm}?date=${day}&page=2`);
    await page.getByRole("button", { name: /^Filters/ }).click();
    await page.getByLabel("Time", { exact: true }).selectOption("evening");
    await expect(page).toHaveURL(`${limitFilm}?date=${day}&page=2`); // not yet
    await page.getByRole("button", { name: "Show results" }).click();
    await expect(page).toHaveURL(`${limitFilm}?date=${day}&time=evening`);
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("date and page links are plain links that keep the filters", async ({
    page,
  }) => {
    await page.goto(`${limitFilm}?date=${day}&area=south-west`);
    await pages(page).getByRole("link", { name: "Page 2" }).click();
    expect(new URL(page.url()).search).toBe(
      `?date=${day}&area=south-west&page=2`,
    );
    await page.getByRole("link", { name: `Remove ${"South West"}` }).click();
    expect(new URL(page.url()).search).toBe(`?date=${day}`);
  });

  test("the filter form applies to the film page, keeping the date", async ({
    page,
  }) => {
    await page.goto(`${limitFilm}?date=${day}&page=2`);
    await page.getByLabel("Time", { exact: true }).selectOption("evening");
    await page
      .locator("summary")
      .filter({ hasText: /^Cinema, / })
      .click();
    await page.getByRole("checkbox", { name: cinemas[0].name }).check();
    await page.getByRole("button", { name: "Apply filters" }).click();
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(
      `${limitFilm}?date=${day}&cinema=${cinemas[0].slug}&time=evening`,
    );
  });
});
