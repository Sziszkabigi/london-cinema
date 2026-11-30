/**
 * London time helpers.
 *
 * Screenings are stored as exact instants (UTC `timestamptz`), but cinemas
 * publish London wall-clock times ("19:30"), and London switches between GMT
 * (UTC+0) and BST (UTC+1). These helpers convert between the two using the
 * runtime's built-in time zone data (Intl), so no library is needed.
 *
 * Dates are plain "YYYY-MM-DD" strings and times are "HH:MM" strings. This
 * avoids ambiguity about which time zone a JavaScript `Date` "means".
 */

export const LONDON_TIME_ZONE = "Europe/London";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const HH_MM = /^([01]\d|2[0-3]):([0-5]\d)$/;

const londonDateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: LONDON_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const londonOffsetFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: LONDON_TIME_ZONE,
  timeZoneName: "shortOffset",
});

function parseIsoDate(isoDate: string): [number, number, number] {
  const match = ISO_DATE.exec(isoDate);
  if (!match) throw new Error(`Expected a YYYY-MM-DD date, got "${isoDate}"`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** The London calendar date ("YYYY-MM-DD") at the given instant. */
export function londonDateOf(instant: Date): string {
  // The en-CA locale formats dates as YYYY-MM-DD.
  return londonDateFormat.format(instant);
}

/** Adds (or subtracts) calendar days to a "YYYY-MM-DD" date. */
export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = parseIsoDate(isoDate);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

/** Day of the week for a "YYYY-MM-DD" date: 0 = Sunday ... 6 = Saturday. */
export function dayOfWeek(isoDate: string): number {
  const [year, month, day] = parseIsoDate(isoDate);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** London's offset from UTC in minutes at the given instant (0 or 60). */
function londonOffsetMinutes(instant: Date): number {
  const label = londonOffsetFormat
    .formatToParts(instant)
    .find((part) => part.type === "timeZoneName")?.value;
  // "GMT", "GMT+0" or "GMT+1" (format varies between runtimes).
  const match = /^GMT(?:([+-])(\d{1,2})(?::(\d{2}))?)?$/.exec(label ?? "");
  if (!match) throw new Error(`Unexpected time zone offset "${label}"`);
  if (!match[1]) return 0;
  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0));
}

/**
 * Converts a London wall-clock date and time to the exact instant it refers to.
 *
 * Example: "2026-07-01" "19:30" (BST) → 2026-07-01T18:30:00Z.
 *
 * At the clock changes, a few wall-clock times are ambiguous (01:00–02:00 on
 * the last Sunday of October happens twice) or don't exist (01:00–02:00 on the
 * last Sunday of March). These never occur as cinema start times, so the result
 * there is simply one reasonable instant.
 */
export function londonLocalToUtc(isoDate: string, time: string): Date {
  const [year, month, day] = parseIsoDate(isoDate);
  const timeMatch = HH_MM.exec(time);
  if (!timeMatch) throw new Error(`Expected an HH:MM time, got "${time}"`);

  // Treat the wall-clock time as if it were UTC, then subtract London's offset.
  // The offset depends on the instant itself, so correct once more using the
  // first estimate. This handles dates on either side of a clock change.
  const wallClockAsUtc = Date.UTC(
    year,
    month - 1,
    day,
    Number(timeMatch[1]),
    Number(timeMatch[2]),
  );
  const firstGuess =
    wallClockAsUtc - londonOffsetMinutes(new Date(wallClockAsUtc)) * 60_000;
  return new Date(
    wallClockAsUtc - londonOffsetMinutes(new Date(firstGuess)) * 60_000,
  );
}
