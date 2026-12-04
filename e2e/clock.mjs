/**
 * A pinned clock for browser tests (`bash e2e/run-at.sh <time>`), so a run
 * can check that no test depends on the time of day, the weekday or the
 * London/UTC date boundary.
 *
 * `E2E_CLOCK_OFFSET_MS` (set once by run-at.sh) moves `Date` by the same
 * amount in every process of the run, so they all agree on "now" and time
 * still passes normally:
 * - Node: run-at.sh loads this file into every Node process with
 *   `NODE_OPTIONS=--import`: the test runner and its workers, the database
 *   preparation (seed and fixtures), and the Next.js build and server.
 * - Browser: e2e/test.ts adds `shiftDate` as an init script to every page.
 *
 * The app and the seed read the time only through `Date` (`new Date()`),
 * never from the database, so this covers them all. Without the variable
 * (normal runs and CI) nothing changes.
 *
 * Plain JavaScript, so Node can load it before any TypeScript tooling.
 */

/** The offset of this run in milliseconds (0 for a normal run). */
export function clockOffset() {
  const offset = Number(process.env.E2E_CLOCK_OFFSET_MS ?? 0);
  return Number.isFinite(offset) ? offset : 0;
}

/**
 * Replaces the global `Date` with one that is `offset` ms ahead (or
 * behind). Self-contained, so it can also run in the browser. Only "now"
 * changes (`new Date()`, `Date()`, `Date.now()`); dates built from values,
 * `instanceof Date` and the prototype behave as before.
 *
 * @param {number} offset
 */
export function shiftDate(offset) {
  const RealDate = globalThis.Date;
  if (Reflect.get(RealDate, "e2eShifted")) return; // once per realm
  const now = () => RealDate.now() + offset;
  globalThis.Date = new Proxy(RealDate, {
    construct: (target, args, newTarget) =>
      Reflect.construct(target, args.length > 0 ? args : [now()], newTarget),
    apply: () => new RealDate(now()).toString(),
    get: (target, key, receiver) =>
      key === "now"
        ? now
        : key === "e2eShifted"
          ? true
          : Reflect.get(target, key, receiver),
  });
}

if (clockOffset() !== 0) shiftDate(clockOffset());
