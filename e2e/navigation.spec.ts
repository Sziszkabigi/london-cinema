import { expect, type Page, test } from "./test";
import { LIMIT_FIXTURE, limitFixtureDate } from "./fixtures";
import { todayInLondon, tomorrowInLondon } from "./helpers";

/**
 * Stage 5: selections survive navigation (docs/plans/ui-performance.md).
 *
 * Only **daily** seed screenings are relied on (src/db/seed/data.ts), never
 * weekday-only ones: "tomorrow" is a different weekday on every run (see
 * e2e/README.md). Daily: Dune at Vue Islington (17:00, 20:15), Everyman
 * King's Cross (16:30, 20:00) and Cineworld Leicester Square (13:00, 17:15,
 * 20:45); The Matrix at Cineworld (18:30); Paddington 2 at Vue Islington
 * (11:00, 14:30).
 */
const tomorrow = tomorrowInLondon();
const dayAfter = (() => {
  const d = new Date(`${tomorrow}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
})();

const menu = (page: Page, label: "Area" | "Cinema") =>
  page.locator("summary").filter({ hasText: new RegExp(`^${label}, `) });
const query = (page: Page) => new URL(page.url()).search.slice(1);
const chip = (page: Page, name: string) =>
  page.getByRole("link", { name: `Remove ${name}` });

/** London "HH:MM" of every showtime button on the page. */
async function showtimes(page: Page): Promise<string[]> {
  return page
    .locator("main a[href^='https://example.com/book']")
    .evaluateAll((as) =>
      as.map((a) => (a.textContent ?? "").match(/\d{2}:\d{2}/)?.[0] ?? ""),
    );
}
/** Cinema slugs linked from the results. */
async function cinemas(page: Page): Promise<string[]> {
  const hrefs = await page
    .locator("main a[href^='/cinemas/']")
    .evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
  return [...new Set(hrefs.map((h) => h.split(/[/?]/)[2]))].sort();
}

const selection =
  "cinema=everyman-kings-cross&cinema=vue-islington&time=evening";

test.describe("with JavaScript (desktop)", () => {
  test("select → change date → search → open a film: date and filters intact", async ({
    page,
  }) => {
    await page.goto(`/?date=${dayAfter}`);
    await menu(page, "Cinema").click();
    await page.getByRole("checkbox", { name: "Vue Islington" }).check();
    await page.getByRole("checkbox", { name: "Everyman King's Cross" }).check();
    await page.keyboard.press("Escape");
    await page.getByLabel("Time", { exact: true }).selectOption("evening");
    await expect(page).toHaveURL(`/?date=${dayAfter}&${selection}`);

    // Change the date: every selection is kept.
    await page
      .getByRole("navigation", { name: "Choose a date" })
      .getByRole("link", { name: /^Tomorrow/ })
      .click();
    await expect(page).toHaveURL(`/?date=${tomorrow}&${selection}`);
    await expect(menu(page, "Cinema")).toHaveText(
      "Cinema, Everyman King's Cross, Vue Islington",
    );

    // Search: every selection is kept.
    await page
      .getByRole("searchbox", { name: "Search films or cinemas" })
      .fill("dune");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`/?date=${tomorrow}&q=dune&${selection}`);

    // Open the film: the date and the compatible filters travel along.
    await page
      .getByRole("heading", { level: 3, name: "Dune: Part Two" })
      .getByRole("link")
      .click();
    await expect(page).toHaveURL(
      `/films/dune-part-two-2024?date=${tomorrow}&${selection}`,
    );
    // The film page's filters (the same as What's on) show them.
    for (const name of ["Everyman King's Cross", "Vue Islington"]) {
      await expect(chip(page, name)).toBeVisible();
    }
    await expect(page.getByLabel("Time", { exact: true })).toHaveValue(
      "evening",
    );
    // The film page applies them: only those cinemas, only evening times.
    expect(await cinemas(page)).toEqual([
      "everyman-kings-cross",
      "vue-islington",
    ]);
    for (const time of await showtimes(page)) {
      expect(time >= "17:00" && time < "21:00", time).toBe(true);
    }

    // And back to What's on with the same date and filters.
    await page
      .getByRole("main")
      .getByRole("link", { name: /What's on/ })
      .click();
    await expect(page).toHaveURL(`/?date=${tomorrow}&${selection}`);
    await expect(page.getByLabel("Time", { exact: true })).toHaveValue(
      "evening",
    );
  });

  test("back and forward restore the filters, the search box and the results", async ({
    page,
  }) => {
    await page.goto(`/?date=${tomorrow}`);
    await page.getByLabel("Time", { exact: true }).selectOption("evening");
    await expect(page).toHaveURL(`/?date=${tomorrow}&time=evening`);
    await menu(page, "Cinema").click();
    await page.getByRole("checkbox", { name: "Vue Islington" }).check();
    await expect(page).toHaveURL(
      `/?date=${tomorrow}&cinema=vue-islington&time=evening`,
    );
    await page.keyboard.press("Escape");
    const search = page.getByRole("searchbox", {
      name: "Search films or cinemas",
    });
    await search.fill("parasite");
    await search.press("Enter");
    await expect(page).toHaveURL(
      `/?date=${tomorrow}&q=parasite&cinema=vue-islington&time=evening`,
    );

    await page.goBack();
    await expect(page).toHaveURL(
      `/?date=${tomorrow}&cinema=vue-islington&time=evening`,
    );
    await expect(search).toHaveValue("");
    await expect(menu(page, "Cinema")).toHaveText("Cinema, Vue Islington");
    await expect(page.getByLabel("Time", { exact: true })).toHaveValue(
      "evening",
    );
    expect(await cinemas(page)).toEqual(["vue-islington"]);

    await page.goBack();
    await expect(page).toHaveURL(`/?date=${tomorrow}&time=evening`);
    await expect(menu(page, "Cinema")).toHaveText("Cinema, All cinemas");

    await page.goBack();
    await expect(page).toHaveURL(`/?date=${tomorrow}`);
    await expect(page.getByLabel("Time", { exact: true })).toHaveValue("");

    await page.goForward();
    await page.goForward();
    await page.goForward();
    await expect(page).toHaveURL(
      `/?date=${tomorrow}&q=parasite&cinema=vue-islington&time=evening`,
    );
    await expect(search).toHaveValue("parasite");
    await expect(menu(page, "Cinema")).toHaveText("Cinema, Vue Islington");
  });

  test("back from a film page returns to the filtered What's on", async ({
    page,
  }) => {
    await page.goto(`/?date=${tomorrow}&area=central&time=evening`);
    await page
      .getByRole("heading", { level: 3, name: "Dune: Part Two" })
      .getByRole("link")
      .click();
    await expect(page).toHaveURL(/\/films\/dune-part-two-2024\?/);
    await page.goBack();
    await expect(page).toHaveURL(
      `/?date=${tomorrow}&area=central&time=evening`,
    );
    await expect(menu(page, "Area")).toHaveText("Area, Central");
    await expect(page.getByLabel("Time", { exact: true })).toHaveValue(
      "evening",
    );
  });

  test("cinema links carry the date, time and format, not areas or cinemas", async ({
    page,
  }) => {
    await page.goto(
      `/?date=${tomorrow}&area=central&cinema=cineworld-leicester-square&format=imax&time=evening`,
    );
    await page
      .getByRole("main")
      .getByRole("link", { name: "Cineworld Leicester Square", exact: true })
      .first()
      .click();
    await expect(page).toHaveURL(
      `/cinemas/cineworld-leicester-square?date=${tomorrow}&format=imax&time=evening`,
    );
    await expect(chip(page, "IMAX")).toBeVisible();
    await expect(chip(page, "Evening (17:00–21:00)")).toBeVisible();
    // Cineworld tomorrow: Dune IMAX 13:00, 17:15, 20:45; The Matrix 4DX 18:30.
    expect((await showtimes(page)).sort()).toEqual(["17:15", "20:45"]);

    // Date links keep the time and format.
    await page
      .getByRole("navigation", { name: "Choose a date" })
      .getByRole("link", { name: /^Today/ })
      .click();
    await expect(page).toHaveURL(
      "/cinemas/cineworld-leicester-square?format=imax&time=evening",
    );

    // Removing one chip keeps the other; "Show all" keeps the date.
    await page.goto(
      `/cinemas/cineworld-leicester-square?date=${tomorrow}&format=imax&time=evening`,
    );
    await chip(page, "Evening (17:00–21:00)").click();
    await expect(page).toHaveURL(
      `/cinemas/cineworld-leicester-square?date=${tomorrow}&format=imax`,
    );
    await page.getByRole("link", { name: "Show all" }).click();
    await expect(page).toHaveURL(
      `/cinemas/cineworld-leicester-square?date=${tomorrow}`,
    );
    // Every time of day and format again. Checked per film, for the daily
    // screenings only (Paddington 2 is added at weekends).
    const card = (title: string) =>
      page.locator("main ol > li").filter({
        has: page.getByRole("heading", { level: 3, name: title }),
      });
    const times = (title: string) =>
      card(title)
        .locator("a[href^='https://example.com/book']")
        .evaluateAll((as) =>
          as.map((a) => a.textContent?.match(/\d{2}:\d{2}/)?.[0] ?? ""),
        );
    expect(await times("Dune: Part Two")).toEqual(["13:00", "17:15", "20:45"]);
    expect(await times("The Matrix")).toEqual(["18:30"]);
  });

  test("film page: the same filters, one change at a time; Clear filters keeps the date", async ({
    page,
  }) => {
    await page.goto(
      `/films/dune-part-two-2024?date=${tomorrow}&area=central&cinema=vue-islington&time=evening`,
    );
    await page.getByLabel("Time", { exact: true }).selectOption("");
    await expect(page).toHaveURL(
      `/films/dune-part-two-2024?date=${tomorrow}&area=central&cinema=vue-islington`,
    );
    // Removing the area keeps the cinema (no area allows every cinema).
    await chip(page, "Central").click();
    await expect(page).toHaveURL(
      `/films/dune-part-two-2024?date=${tomorrow}&cinema=vue-islington`,
    );
    expect(await cinemas(page)).toEqual(["vue-islington"]);
    await page.getByRole("link", { name: "Clear filters" }).click();
    await expect(page).toHaveURL(`/films/dune-part-two-2024?date=${tomorrow}`);
    await expect(page.getByRole("link", { name: "Clear filters" })).toHaveCount(
      0,
    );
  });

  test("film page: cinema links carry that day and the time/format", async ({
    page,
  }) => {
    await page.goto(`/films/dune-part-two-2024?date=${tomorrow}&time=evening`);
    await page
      .getByRole("main")
      .getByRole("link", { name: "Vue Islington", exact: true })
      .click();
    await expect(page).toHaveURL(
      `/cinemas/vue-islington?date=${tomorrow}&time=evening`,
    );
    // "All films on this day" goes back to What's on with the filters.
    await page.goto(
      `/films/dune-part-two-2024?date=${dayAfter}&area=central&time=evening`,
    );
    await page.getByRole("link", { name: /All films on this day/ }).click();
    await expect(page).toHaveURL(
      `/?date=${dayAfter}&area=central&time=evening`,
    );
  });

  test("a film page with no matching screenings explains and offers Show all", async ({
    page,
  }) => {
    await page.goto(`/films/paddington-2-2017?date=${tomorrow}&time=late`);
    await expect(
      page.getByText("No screenings match your filters"),
    ).toBeVisible();
    await page.getByRole("link", { name: "Show all screenings" }).click();
    await expect(page).toHaveURL(`/films/paddington-2-2017?date=${tomorrow}`);
  });
});

test.describe("empty states keep the selections", () => {
  test("a selected cinema with nothing that day stays selected and is named", async ({
    page,
  }) => {
    const [test01] = LIMIT_FIXTURE.cinemas; // screens 3 and 300 days ahead
    await page.goto(`/?date=${tomorrow}&cinema=${test01.slug}`);
    expect(query(page)).toBe(`date=${tomorrow}&cinema=${test01.slug}`);
    await expect(
      page.getByText(new RegExp(`^${test01.name} has no screenings on `)),
    ).toBeVisible();
    await expect(chip(page, test01.name)).toBeVisible();
    // "Next screenings: <date>" (its next date, 3 days ahead) keeps the
    // cinema; there's no automatic jump.
    const next = limitFixtureDate(todayInLondon());
    await page.getByRole("link", { name: /^Next screenings: / }).click();
    await expect(page).toHaveURL(`/?date=${next}&cinema=${test01.slug}`);
  });

  test("ways out remove one filter and keep the rest", async ({ page }) => {
    // Daily at Vue Islington: Paddington 2 at 11:00 and 14:30, nothing in
    // the evening.
    await page.goto(
      `/?date=${tomorrow}&q=paddington&cinema=vue-islington&time=evening`,
    );
    await expect(
      page.getByText("No screenings match your filters"),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Clear search" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Any time of day" }).click();
    await expect(page).toHaveURL(
      `/?date=${tomorrow}&q=paddington&cinema=vue-islington`,
    );
    await expect(
      page.getByRole("heading", { level: 3, name: "Paddington 2" }),
    ).toBeVisible();
  });
});

test.describe("canonical and old URLs", () => {
  test("film and cinema pages drop what they don't use, keeping UTMs", async ({
    page,
  }) => {
    await page.goto(
      `/films/dune-part-two-2024?q=dune&utm_source=newsletter&time=evening&date=${tomorrow}&page=2`,
    );
    expect(page.url()).toMatch(
      new RegExp(
        `/films/dune-part-two-2024\\?date=${tomorrow}&time=evening&utm_source=newsletter$`,
      ),
    );
    await page.goto(
      `/cinemas/vue-islington?area=north&cinema=x&date=${tomorrow}&time=evening`,
    );
    expect(page.url()).toMatch(
      new RegExp(`/cinemas/vue-islington\\?date=${tomorrow}&time=evening$`),
    );
  });

  test("an incompatible cinema is dropped on a film page; the area is kept", async ({
    page,
  }) => {
    await page.goto(
      `/films/dune-part-two-2024?date=${tomorrow}&area=north&cinema=vue-islington`,
    );
    expect(query(page)).toBe(`date=${tomorrow}&area=north`);
    await expect(
      page.getByText("No screenings match your filters"),
    ).toBeVisible();
  });

  test("old plain URLs still work without a redirect", async ({ page }) => {
    for (const url of [
      "/films/dune-part-two-2024",
      `/cinemas/vue-islington?date=${tomorrow}`,
      `/?date=${tomorrow}&area=central`,
    ]) {
      const response = await page.goto(url);
      expect(response?.status(), url).toBe(200);
      expect(response?.request().redirectedFrom(), url).toBeNull();
    }
  });

  test("parameterised film and cinema pages are noindex, plain ones aren't", async ({
    page,
  }) => {
    const robots = page.locator('meta[name="robots"]');
    await page.goto(`/films/dune-part-two-2024?date=${tomorrow}`);
    await expect(robots).toHaveAttribute("content", "noindex, follow");
    await page.goto(`/cinemas/vue-islington?time=evening`);
    await expect(robots).toHaveAttribute("content", "noindex, follow");
    await page.goto("/films/dune-part-two-2024");
    await expect(robots).toHaveCount(0);
    await page.goto("/cinemas/vue-islington");
    await expect(robots).toHaveCount(0);
  });
});

test.describe("on mobile (with JavaScript)", () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test("Show results, then a date and a film keep the selections", async ({
    page,
  }) => {
    await page.goto(`/?date=${dayAfter}`);
    await page.getByRole("button", { name: /^Filters/ }).click();
    await menu(page, "Cinema").click();
    await page.getByRole("checkbox", { name: "Vue Islington" }).check();
    await page.getByLabel("Time", { exact: true }).selectOption("evening");
    await page.getByRole("button", { name: "Show results" }).click();
    await expect(page).toHaveURL(
      `/?date=${dayAfter}&cinema=vue-islington&time=evening`,
    );
    await page
      .getByRole("navigation", { name: "Choose a date" })
      .getByRole("link", { name: /^Tomorrow/ })
      .click();
    await expect(page).toHaveURL(
      `/?date=${tomorrow}&cinema=vue-islington&time=evening`,
    );
    await page
      .getByRole("heading", { level: 3, name: "Dune: Part Two" })
      .getByRole("link")
      .click();
    await expect(page).toHaveURL(
      `/films/dune-part-two-2024?date=${tomorrow}&cinema=vue-islington&time=evening`,
    );
    await expect(chip(page, "Vue Islington")).toBeVisible();
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("date links, search and film links keep the selections", async ({
    page,
  }) => {
    await page.goto(`/?date=${dayAfter}&${selection}`);
    await page
      .getByRole("navigation", { name: "Choose a date" })
      .getByRole("link", { name: /^Tomorrow/ })
      .click();
    expect(query(page)).toBe(`date=${tomorrow}&${selection}`);

    await page
      .getByRole("searchbox", { name: "Search films or cinemas" })
      .fill("dune");
    await page.getByRole("button", { name: "Search" }).click();
    // The plain form's URL is redirected to the canonical one.
    expect(query(page)).toBe(`date=${tomorrow}&q=dune&${selection}`);

    await page
      .getByRole("heading", { level: 3, name: "Dune: Part Two" })
      .getByRole("link")
      .click();
    expect(new URL(page.url()).pathname + "?" + query(page)).toBe(
      `/films/dune-part-two-2024?date=${tomorrow}&${selection}`,
    );
    // The film page's filter form works without JavaScript too.
    await page.getByLabel("Time", { exact: true }).selectOption("");
    await page.getByRole("button", { name: "Apply filters" }).click();
    expect(query(page)).toBe(
      `date=${tomorrow}&cinema=everyman-kings-cross&cinema=vue-islington`,
    );
  });

  test("cinema page date links and chips work as plain links", async ({
    page,
  }) => {
    await page.goto(`/cinemas/vue-islington?date=${tomorrow}&time=evening`);
    await page
      .getByRole("navigation", { name: "Choose a date" })
      .getByRole("link", { name: /^Today/ })
      .click();
    expect(query(page)).toBe("time=evening");
    // Exact: once today's evening is over, the empty state adds "Show all
    // screenings" too.
    await page.getByRole("link", { name: "Show all", exact: true }).click();
    expect(new URL(page.url()).search).toBe("");
  });
});
