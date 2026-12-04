/**
 * Playwright's `test` and `expect` for this project's browser tests. Specs
 * import them from here, not from "@playwright/test", so that a pinned-clock
 * run (`bash e2e/run-at.sh <time>`, see e2e/clock.mjs) also moves the
 * browser's clock, like the server's and the test runner's. In normal runs
 * and CI it's Playwright's own `test`.
 */
import { test as base } from "@playwright/test";
import { clockOffset, shiftDate } from "./clock.mjs";

export { expect } from "@playwright/test";
export type { Locator, Page } from "@playwright/test";

export const test = base.extend({
  // `provide`, not the usual `use`: React lint rules treat `use` as a hook.
  context: async ({ context }, provide) => {
    const offset = clockOffset();
    if (offset !== 0) await context.addInitScript(shiftDate, offset);
    await provide(context);
  },
});
