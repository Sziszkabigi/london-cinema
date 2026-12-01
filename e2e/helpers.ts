import AxeBuilder from "@axe-core/playwright";
import type { Page, TestInfo } from "@playwright/test";

/** Tomorrow's London date: the seed always has screenings then. */
export function tomorrowInLondon(): string {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
  }).format(new Date());
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/**
 * Accessibility issues already found in the current UI, each with the stage
 * that fixes it (docs/plans/ui-performance.md). They're reported as test
 * annotations instead of failures, so new violations still fail. Remove an
 * entry once it's fixed.
 */
export const KNOWN_A11Y_ISSUES: Record<string, string> = {
  "label-content-name-mismatch":
    "Showtime buttons show '13:00 IMAX' but are named 'Book 13:00, <film> at <cinema>, IMAX (opens in a new tab)': the visible text isn't a continuous part of the name (WCAG 2.5.3 Label in Name). Fix planned in Stage 10.",
};

/**
 * Runs axe (WCAG 2.0–2.2 A and AA rules) and returns the serious and
 * critical violations that aren't known issues. The full report is attached
 * to the test, and known issues are added as annotations.
 */
export async function seriousA11yViolations(page: Page, testInfo: TestInfo) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  await testInfo.attach("axe-results", {
    body: JSON.stringify(results.violations, null, 2),
    contentType: "application/json",
  });
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  for (const v of serious.filter((v) => KNOWN_A11Y_ISSUES[v.id])) {
    testInfo.annotations.push({
      type: "known accessibility issue",
      description: `${v.id} × ${v.nodes.length}: ${KNOWN_A11Y_ISSUES[v.id]}`,
    });
  }
  return serious
    .filter((v) => !KNOWN_A11Y_ISSUES[v.id])
    .map((v) => `${v.id} (${v.impact}): ${v.help} × ${v.nodes.length}`);
}

/** True when the page is wider than the viewport (horizontal scrolling). */
export async function hasHorizontalOverflow(page: Page): Promise<boolean> {
  return page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
}
