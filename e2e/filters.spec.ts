import { expect, type Page, test } from "./test";
import { LIMIT_FIXTURE, limitFixtureDate } from "./fixtures";
import { tomorrowInLondon } from "./helpers";

const tomorrow = tomorrowInLondon();
const today = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/London",
}).format(new Date());

/**
 * The Area or Cinema dropdown's toggle (a <summary>). Its text is the label
 * (for screen readers), then the selection: "Area, All areas".
 */
function menu(page: Page, label: "Area" | "Cinema") {
  return page.locator("summary").filter({ hasText: new RegExp(`^${label}, `) });
}

/** The cinema slugs the results link to. */
async function listedCinemas(page: Page): Promise<string[]> {
  const hrefs = await page
    .locator("main a[href^='/cinemas/']")
    .evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
  // "/cinemas/vue-islington?date=…" → "vue-islington"
  return [...new Set(hrefs.map((h) => h.split(/[/?#]/)[2]))].sort();
}

/**
 * Holds back the page's JavaScript until `release()` is called, so controls
 * can be used before React hydrates them (as on a slow phone; CI hit this
 * under load). Scripts only: the stylesheet must load, or nothing is
 * rendered. Deferred scripts hold back DOMContentLoaded too, so go to the
 * page with `waitUntil: "commit"`.
 */
async function holdBackScripts(page: Page): Promise<() => void> {
  let release = () => {};
  const ready = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/_next\/static\/.*\.js(\?|$)/, async (route) => {
    await ready;
    await route.continue();
  });
  return release;
}

/** Whether each part of the page a floating dropdown can cover is inert. */
function inertUnderlay(page: Page): Promise<boolean[]> {
  return page
    .locator("[data-dropdown-underlay]")
    .evaluateAll((els) => els.map((el) => (el as HTMLElement).inert));
}

/** The query string after the path, e.g. "date=…&area=central". */
function query(page: Page): string {
  return new URL(page.url()).search.slice(1);
}

test.describe("filters on desktop (with JavaScript)", () => {
  test("ticking an area applies it, shows a chip, and the chip removes it", async ({
    page,
  }) => {
    await page.goto(`/?date=${tomorrow}`);
    await menu(page, "Area").click();
    await page.getByRole("checkbox", { name: "Central" }).check();
    await expect(page).toHaveURL(`/?date=${tomorrow}&area=central`);
    await expect(menu(page, "Area")).toHaveText("Area, Central");
    await page.keyboard.press("Escape"); // the open menu covers the chips
    const chip = page.getByRole("link", { name: "Remove Central" });
    await expect(chip).toBeVisible();
    await chip.click();
    await expect(page).toHaveURL(`/?date=${tomorrow}`);
    await expect(menu(page, "Area")).toHaveText("Area, All areas");
  });

  test("several cinemas: one canonical URL, only they are listed", async ({
    page,
  }) => {
    await page.goto(`/?date=${tomorrow}`);
    await menu(page, "Cinema").click();
    await page.getByRole("checkbox", { name: "Vue Islington" }).check();
    await page.getByRole("checkbox", { name: "Picturehouse Central" }).check();
    // Both ticks become one update, with the cinemas sorted.
    await expect(page).toHaveURL(
      `/?date=${tomorrow}&cinema=picturehouse-central&cinema=vue-islington`,
    );
    await expect(menu(page, "Cinema")).toHaveText(
      "Cinema, Picturehouse Central, Vue Islington",
    );
    expect(await listedCinemas(page)).toEqual([
      "picturehouse-central",
      "vue-islington",
    ]);
    await expect(
      page.getByRole("link", { name: "Remove Vue Islington" }),
    ).toBeVisible();
  });

  test("the cinema search narrows the list without reloading results", async ({
    page,
  }) => {
    await page.goto(`/?date=${tomorrow}`);
    const before = page.url();
    let navigations = 0;
    page.on("request", (r) => {
      // A navigation, or a client-side update (an RSC request that isn't a
      // link prefetch).
      const h = r.headers();
      if (r.isNavigationRequest() || (h["rsc"] && !h["next-router-prefetch"]))
        navigations++;
    });
    await menu(page, "Cinema").click();
    const search = page.getByRole("searchbox", { name: "Search cinemas" });
    await search.fill("islington");
    await expect(
      page.getByRole("checkbox", { name: "Vue Islington" }),
    ).toBeVisible();
    await expect(
      page.getByRole("checkbox", { name: "Picturehouse Central" }),
    ).toHaveCount(0);
    await search.press("Enter"); // must not submit the form
    await search.fill("no such cinema");
    await expect(page.getByText("No cinemas match.")).toBeVisible();
    // Absence check: give a would-be update (400 ms delay) time to happen.
    await page.waitForTimeout(800);
    expect(page.url()).toBe(before);
    expect(navigations).toBe(0);
  });

  test("changing areas deselects cinemas outside them at once", async ({
    page,
  }) => {
    // Seed: every cinema is in Central.
    await page.goto(
      `/?date=${tomorrow}&area=central&area=north&cinema=vue-islington`,
    );
    await menu(page, "Area").click();
    await page.getByRole("checkbox", { name: "Central" }).uncheck();
    await expect(menu(page, "Cinema")).toHaveText("Cinema, All cinemas");
    await expect(page).toHaveURL(`/?date=${tomorrow}&area=north`);
  });

  test("time and format keep several selected cinemas", async ({ page }) => {
    await page.goto(
      `/?date=${tomorrow}&cinema=picturehouse-central&cinema=vue-islington`,
    );
    await page.getByLabel("Time", { exact: true }).selectOption("evening");
    await expect(page).toHaveURL(
      `/?date=${tomorrow}&cinema=picturehouse-central&cinema=vue-islington&time=evening`,
    );
  });

  test("keyboard: Enter opens a menu, Space ticks, Escape closes it and returns focus", async ({
    page,
  }) => {
    await page.goto(`/?date=${tomorrow}`);
    const toggle = menu(page, "Area");
    await toggle.focus();
    await page.keyboard.press("Enter");
    const central = page.getByRole("checkbox", { name: "Central" });
    await expect(central).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(central).toBeFocused();
    await page.keyboard.press("Space");
    await expect(central).toBeChecked();
    await page.keyboard.press("Escape");
    await expect(central).toBeHidden();
    await expect(toggle).toBeFocused();
    await expect(page).toHaveURL(`/?date=${tomorrow}&area=central`);
  });

  test("Clear in a menu removes that filter only", async ({ page }) => {
    await page.goto(
      `/?date=${tomorrow}&area=central&cinema=vue-islington&time=evening`,
    );
    await menu(page, "Cinema").click();
    await page.getByRole("button", { name: "Clear cinemas" }).click();
    await expect(page).toHaveURL(
      `/?date=${tomorrow}&area=central&time=evening`,
    );
  });

  test("an open dropdown makes the content it floats over inert; a click there only closes it", async ({
    page,
  }) => {
    const url = `/?date=${tomorrow}&area=central&cinema=picturehouse-central&cinema=vue-islington`;
    await page.goto(url);
    await expect(page.locator("[data-dropdown-underlay]")).toHaveCount(2); // the chips row and the results

    // The first chip, left of the Cinema dropdown, stays visible but inert.
    const chipBox = await page
      .getByRole("link", { name: "Remove Central" })
      .boundingBox();
    await menu(page, "Cinema").click();
    await expect(page.locator("details[open]")).toHaveCount(1);
    // Polled: if the click came before hydration, the menu is adopted (and
    // the content made inert) once React is ready.
    await expect.poll(() => inertUnderlay(page)).toEqual([true, true]);

    // Clicking the visible chip only closes the menu (no navigation).
    await page.mouse.click(
      chipBox!.x + chipBox!.width / 2,
      chipBox!.y + chipBox!.height / 2,
    );
    await expect(page.locator("details[open]")).toHaveCount(0);
    await expect.poll(() => inertUnderlay(page)).toEqual([false, false]);
    expect(page.url()).toMatch(new RegExp(`${url.replace(/[?]/g, "\\?")}$`));

    // Closed: the chip works again.
    await page.getByRole("link", { name: "Remove Central" }).click();
    await expect(page).toHaveURL(
      `/?date=${tomorrow}&cinema=picturehouse-central&cinema=vue-islington`,
    );
  });

  test("changes made before the page is ready are applied once it is", async ({
    page,
  }) => {
    const release = await holdBackScripts(page);
    await page.goto(`/?date=${tomorrow}`, { waitUntil: "commit" });
    const time = page.getByLabel("Time", { exact: true });
    await expect(time).toBeVisible();
    await time.selectOption("evening");
    await menu(page, "Area").click(); // <details> opens without JavaScript
    await page.getByRole("checkbox", { name: "Central" }).check();
    expect(page.url()).toMatch(new RegExp(`/\\?date=${tomorrow}$`)); // not yet
    release();
    await expect(page).toHaveURL(
      `/?date=${tomorrow}&area=central&time=evening`,
    );
    await expect(page.getByLabel("Time", { exact: true })).toHaveValue(
      "evening",
    );
  });

  for (const [name, path] of [
    ["What's on", "/"],
    ["a film page", "/films/dune-part-two-2024"],
  ] as const) {
    test(`${name}: a menu opened before the page is ready works once it is`, async ({
      page,
    }) => {
      const url = `${path}?date=${tomorrow}&area=central&cinema=picturehouse-central&cinema=vue-islington`;
      const release = await holdBackScripts(page);
      await page.goto(url, { waitUntil: "commit" });
      await expect(page.locator("[data-dropdown-underlay]")).toHaveCount(2);
      await menu(page, "Cinema").click(); // <details> opens without JavaScript
      await expect(page.locator("details[open]")).toHaveCount(1);
      release();
      // Once React is ready, it's the open menu: the content it floats over
      // is inert, and Escape closes it and returns focus to its toggle.
      await expect.poll(() => inertUnderlay(page)).toEqual([true, true]);
      await page.keyboard.press("Escape");
      await expect(page.locator("details[open]")).toHaveCount(0);
      await expect(menu(page, "Cinema")).toBeFocused();
      await expect.poll(() => inertUnderlay(page)).toEqual([false, false]);
      expect(page.url()).toMatch(new RegExp(`${url.replace(/[?]/g, "\\?")}$`));
    });
  }

  test("text typed in the cinema search before the page is ready still narrows the list", async ({
    page,
  }) => {
    const release = await holdBackScripts(page);
    await page.goto(`/?date=${tomorrow}`, { waitUntil: "commit" });
    await menu(page, "Cinema").click();
    const search = page.getByRole("searchbox", { name: "Search cinemas" });
    await search.fill("vue");
    release();
    const choices = page.locator("details[open]").getByRole("checkbox");
    await expect(choices).toHaveCount(1);
    await expect(choices).toHaveAccessibleName("Vue Islington");
    await expect(search).toHaveValue("vue");
    await expect(page.getByText("1 cinema found")).toBeAttached();
  });

  test("Clear filters keeps the date", async ({ page }) => {
    await page.goto(`/?date=${tomorrow}&area=central&time=evening`);
    await page.getByRole("link", { name: "Clear filters" }).click();
    await expect(page).toHaveURL(`/?date=${tomorrow}`);
  });
});

test.describe("the 20-cinema limit (21 test cinemas, e2e/fixtures.ts)", () => {
  const date = limitFixtureDate(today);
  const slugs = LIMIT_FIXTURE.cinemas.map((c) => c.slug);
  const names = LIMIT_FIXTURE.cinemas.map((c) => c.name);
  const cinemaParams = (list: readonly string[]) =>
    list.map((slug) => `&cinema=${slug}`).join("");
  const box = (page: Page, name: string) =>
    page.getByRole("checkbox", { name, exact: true });
  const limitMessage = (page: Page) =>
    page.getByRole("status").filter({ hasText: "the maximum" });

  test("at 20, the others are disabled with a message; deselecting frees a place", async ({
    page,
  }) => {
    // 19 selected through the URL, the 20th by ticking.
    await page.goto(
      `/?date=${date}&area=${LIMIT_FIXTURE.area}${cinemaParams(slugs.slice(0, 19))}`,
    );
    await menu(page, "Cinema").click();
    await expect(page.locator("details[open] input:disabled")).toHaveCount(0);
    await expect(limitMessage(page)).toHaveCount(0);

    await box(page, names[19]).check();
    await expect(page).toHaveURL(
      `/?date=${date}&area=${LIMIT_FIXTURE.area}${cinemaParams(slugs.slice(0, 20))}`,
    );
    // The 21st is disabled; the 20 selected ones stay enabled (deselectable).
    await expect(box(page, names[20])).toBeDisabled();
    await expect(box(page, names[20])).not.toBeChecked();
    await expect(page.locator("details[open] input:disabled")).toHaveCount(1);
    for (const name of names.slice(0, 20)) {
      await expect(box(page, name)).toBeChecked();
      await expect(box(page, name)).toBeEnabled();
    }
    await expect(limitMessage(page)).toHaveText(
      "20 cinemas selected, the maximum. Remove one to choose another, or choose areas instead.",
    );

    // Deselecting one frees a place: the 21st can be chosen.
    await box(page, names[4]).uncheck();
    await expect(box(page, names[20])).toBeEnabled();
    await expect(limitMessage(page)).toHaveCount(0);
    await expect(page).toHaveURL(
      `/?date=${date}&area=${LIMIT_FIXTURE.area}${cinemaParams(slugs.slice(0, 20).filter((s) => s !== slugs[4]))}`,
    );
    await box(page, names[20]).check();
    await expect(box(page, names[4])).toBeDisabled();
    await expect(page).toHaveURL(new RegExp(`cinema=${slugs[20]}$`));
  });

  test("a URL with 21 cinemas keeps the first 20", async ({ page }) => {
    await page.goto(`/?date=${date}${cinemaParams(slugs)}`);
    expect(new URL(page.url()).searchParams.getAll("cinema")).toEqual(
      slugs.slice(0, 20),
    );
    await menu(page, "Cinema").click();
    await expect(box(page, names[20])).toBeDisabled();
    await expect(limitMessage(page)).toBeVisible();
  });
});

test("the Area menu always lists all seven areas", async ({ page }) => {
  // Seed: only Central has screenings tomorrow.
  await page.goto(`/?date=${tomorrow}`);
  await menu(page, "Area").click();
  await expect(
    page.getByRole("group", { name: "Areas" }).getByRole("checkbox"),
  ).toHaveCount(7);
  const labels = await page
    .getByRole("group", { name: "Areas" })
    .getByRole("checkbox")
    .evaluateAll((inputs) =>
      inputs.map((i) => i.closest("label")?.textContent?.trim()),
    );
  expect(labels).toEqual([
    "Central",
    "North",
    "North West",
    "East",
    "South East",
    "South West",
    "West",
  ]);
  // An area without screenings can still be chosen.
  await page.getByRole("checkbox", { name: "North", exact: true }).check();
  await expect(page).toHaveURL(`/?date=${tomorrow}&area=north`);
  await expect(
    page.getByText("No screenings match your filters"),
  ).toBeVisible();
});

test.describe("filters on mobile (with JavaScript)", () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test("the panel opens with a toggle; changes wait for Show results", async ({
    page,
  }) => {
    await page.goto(`/?date=${tomorrow}`);
    const toggle = page.getByRole("button", { name: /^Filters/ });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(menu(page, "Area")).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");

    await menu(page, "Area").click();
    await page.getByRole("checkbox", { name: "Central" }).check();
    await menu(page, "Cinema").click();
    // In the page flow on mobile: it covers nothing, so nothing is inert
    // (here only the results exist: no chips before "Show results").
    const inertStates = await page
      .locator("[data-dropdown-underlay]")
      .evaluateAll((els) => els.map((el) => (el as HTMLElement).inert));
    expect(inertStates.length).toBeGreaterThan(0);
    expect(inertStates.every((isInert) => !isInert)).toBe(true);
    await page.getByRole("checkbox", { name: "Vue Islington" }).check();
    await page.getByLabel("Time", { exact: true }).selectOption("evening");
    await page.waitForTimeout(800); // absence check: nothing applies yet
    await expect(page).toHaveURL(`/?date=${tomorrow}`);

    await page.getByRole("button", { name: "Show results" }).click();
    await expect(page).toHaveURL(
      `/?date=${tomorrow}&area=central&cinema=vue-islington&time=evening`,
    );
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toHaveText(/Filters \(3\)/);
    // Chips stay visible outside the closed panel.
    await expect(
      page.getByRole("link", { name: "Remove Vue Islington" }),
    ).toBeVisible();
  });
});

test.describe("canonical URLs", () => {
  test("invalid values are dropped, never an error", async ({ page }) => {
    const response = await page.goto(
      `/?date=${tomorrow}&area=mars&format=%3Cscript%3E&cinema=..%2Fetc`,
    );
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(`/?date=${tomorrow}`);
    await expect(page.getByRole("heading", { level: 3 }).first()).toBeVisible();
  });

  test("old single-selection URLs redirect to the canonical order", async ({
    page,
  }) => {
    await page.goto(`/?cinema=vue-islington&date=${tomorrow}&area=central`);
    expect(query(page)).toBe(
      `date=${tomorrow}&area=central&cinema=vue-islington`,
    );
    await expect(
      page.getByRole("heading", { level: 3, name: "Dune: Part Two" }),
    ).toBeVisible();
    await menu(page, "Cinema").click();
    await expect(
      page.getByRole("checkbox", { name: "Vue Islington" }),
    ).toBeChecked();
  });

  test("an incompatible cinema is dropped; the areas are kept", async ({
    page,
  }) => {
    // Seed: every cinema is Central, so North excludes Vue Islington.
    await page.goto(`/?date=${tomorrow}&area=north&cinema=vue-islington`);
    expect(query(page)).toBe(`date=${tomorrow}&area=north`);
    await expect(
      page.getByText("No screenings match your filters"),
    ).toBeVisible();
  });

  test("several areas, duplicated and unordered, become one URL", async ({
    page,
  }) => {
    await page.goto(
      `/?date=${tomorrow}&area=north&area=central&area=north&cinema=vue-islington&cinema=vue-islington`,
    );
    expect(query(page)).toBe(
      `date=${tomorrow}&area=central&area=north&cinema=vue-islington`,
    );
    await expect(menu(page, "Area")).toHaveText("Area, Central, North");
    expect(page.url()).not.toContain("__several__");
  });

  test("today's date is not written in the URL", async ({ page }) => {
    await page.goto(`/?date=${today}&area=central`);
    expect(query(page)).toBe("area=central");
  });

  test("UTM parameters survive the redirect, after the filters", async ({
    page,
  }) => {
    const response = await page.goto(
      `/?utm_campaign=winter&cinema=vue-islington&utm_source=newsletter&utm_source=other&date=${tomorrow}&area=central&utm_medium=`,
    );
    expect(response?.status()).toBe(200);
    expect(query(page)).toBe(
      `date=${tomorrow}&area=central&cinema=vue-islington&utm_source=newsletter&utm_campaign=winter`,
    );
    // They don't affect the filters or the links the page builds.
    expect(await listedCinemas(page)).toEqual(["vue-islington"]);
    const hrefs = await page
      .locator("a[href^='/']")
      .evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
    expect(hrefs.filter((h) => h.includes("utm_"))).toEqual([]);
    // Search engines: filtered pages stay out of the index regardless.
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex, follow",
    );
  });

  test("an already canonical URL with UTM parameters isn't redirected", async ({
    page,
  }) => {
    const url = `/?date=${tomorrow}&area=central&utm_source=newsletter&utm_medium=email`;
    const response = await page.goto(url);
    expect(response?.request().redirectedFrom()).toBeNull();
    expect(page.url()).toMatch(new RegExp(`${url.replace(/[?]/g, "\\?")}$`));
  });
});

/**
 * Without JavaScript (fixed in Stage 1b): pages are rendered completely
 * before they're sent (no <Suspense> streaming). The filter form is a plain
 * GET form: the dropdowns are <details> elements with checkboxes, "Apply
 * filters" submits, and the page redirects to the canonical URL. On mobile
 * the filter panel is shown open.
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

  for (const [path, content] of [
    [`/?date=${tomorrow}`, "main h3"],
    ["/films", "main h3"],
    ["/cinemas", "main h3"],
    // One date at a time (Stage 8): the day is the h2, cinemas are rows.
    [
      `/films/dune-part-two-2024?date=${tomorrow}`,
      "main a[href^='https://example.com/book']",
    ],
    [`/cinemas/vue-islington?date=${tomorrow}`, "main h3"],
  ] as const) {
    test(`content is visible on ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("main h2").first()).toBeVisible();
      await expect(page.locator(content).first()).toBeVisible();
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

  test("the dropdowns open, and Apply leads to the canonical URL", async ({
    page,
  }) => {
    await page.goto(`/?date=${tomorrow}`);
    await expect(
      page.getByRole("searchbox", { name: "Search cinemas" }),
    ).toBeHidden(); // needs JavaScript
    await menu(page, "Area").click();
    await page.getByRole("checkbox", { name: "Central" }).check();
    await menu(page, "Cinema").click();
    await page.getByRole("checkbox", { name: "Vue Islington" }).check();
    await page.getByRole("checkbox", { name: "Picturehouse Central" }).check();
    await page.getByRole("button", { name: "Apply filters" }).click();
    expect(query(page)).toBe(
      `date=${tomorrow}&area=central&cinema=picturehouse-central&cinema=vue-islington`,
    );
    expect(await listedCinemas(page)).toEqual([
      "picturehouse-central",
      "vue-islington",
    ]);
  });

  test("Apply keeps several selected cinemas when another filter changes", async ({
    page,
  }) => {
    await page.goto(
      `/?date=${tomorrow}&cinema=picturehouse-central&cinema=vue-islington`,
    );
    await page.getByLabel("Time", { exact: true }).selectOption("evening");
    await page.getByRole("button", { name: "Apply filters" }).click();
    expect(query(page)).toBe(
      `date=${tomorrow}&cinema=picturehouse-central&cinema=vue-islington&time=evening`,
    );
  });

  test("chips remove a selection as plain links", async ({ page }) => {
    await page.goto(`/?date=${tomorrow}&area=central&cinema=vue-islington`);
    await page.getByRole("link", { name: "Remove Vue Islington" }).click();
    expect(query(page)).toBe(`date=${tomorrow}&area=central`);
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
    await expect(
      page.getByRole("button", { name: "Show results" }),
    ).toBeHidden(); // needs JavaScript; "Apply filters" instead
    await menu(page, "Area").click();
    await page.getByRole("checkbox", { name: "Central" }).check();
    await page.getByRole("button", { name: "Apply filters" }).click();
    expect(query(page)).toBe(`date=${tomorrow}&area=central`);
  });
});
