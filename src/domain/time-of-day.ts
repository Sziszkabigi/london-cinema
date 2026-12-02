import { addDays, londonLocalToUtc } from "./london-time";

/** Time-of-day filter buckets, by London start time. */
export const TIMES_OF_DAY = [
  "morning",
  "afternoon",
  "evening",
  "late",
] as const;

export type TimeOfDay = (typeof TIMES_OF_DAY)[number];

/** Start (inclusive) and end (exclusive) London wall-clock times. */
const RANGES: Record<TimeOfDay, { from: string; to: string | null }> = {
  morning: { from: "00:00", to: "12:00" },
  afternoon: { from: "12:00", to: "17:00" },
  evening: { from: "17:00", to: "21:00" },
  late: { from: "21:00", to: null }, // until midnight
};

export const TIME_OF_DAY_LABELS: Record<TimeOfDay, string> = {
  morning: "Morning (before 12:00)",
  afternoon: "Afternoon (12:00–17:00)",
  evening: "Evening (17:00–21:00)",
  late: "Late (from 21:00)",
};

/**
 * A time of day as London hours: from (inclusive) and to (exclusive, null =
 * midnight). For filtering screenings across many days at once (film
 * pages), where one UTC range per day isn't practical.
 */
export function timeOfDayHours(timeOfDay: TimeOfDay): {
  from: number;
  to: number | null;
} {
  const { from, to } = RANGES[timeOfDay];
  const hour = (hhmm: string) => Number(hhmm.slice(0, 2));
  return { from: hour(from), to: to === null ? null : hour(to) };
}

export function isTimeOfDay(value: string): value is TimeOfDay {
  return (TIMES_OF_DAY as readonly string[]).includes(value);
}

/**
 * The exact time range of screenings to show for a London date, optionally
 * narrowed to a time of day, and never including screenings that have already
 * started.
 *
 * Returns `null` when nothing can match, e.g. "this morning" at 15:00.
 *
 * Working out one UTC range here, instead of filtering on the hour in SQL,
 * lets the database answer with a simple indexed `starts_at` range scan.
 */
export function screeningWindow({
  date,
  timeOfDay,
  now,
}: {
  date: string;
  timeOfDay?: TimeOfDay;
  now: Date;
}): { from: Date; to: Date } | null {
  const range = timeOfDay ? RANGES[timeOfDay] : { from: "00:00", to: null };

  const start = londonLocalToUtc(date, range.from);
  const end =
    range.to === null
      ? londonLocalToUtc(addDays(date, 1), "00:00")
      : londonLocalToUtc(date, range.to);

  // Hide screenings that have already started.
  const from = start < now ? now : start;
  return from < end ? { from, to: end } : null;
}
