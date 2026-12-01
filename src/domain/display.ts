/**
 * How dates, times and screening details are shown to users. One tested place
 * for display rules, so every page formats things the same way.
 *
 * Everything is shown in London time, whatever time zone the server runs in
 * (production servers usually run in UTC).
 */
import { formatLabel } from "./formats";
import type { Showtime } from "./listings";
import { addDays, LONDON_TIME_ZONE, londonDateOf } from "./london-time";

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: LONDON_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "19:30" in London time. */
export function formatLondonTime(instant: Date): string {
  return timeFormat.format(instant);
}

/** 166 → "2h 46m", 90 → "1h 30m", 45 → "45m". */
export function formatRuntime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest}m`;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

// Calendar dates are formatted in UTC because "YYYY-MM-DD" strings are turned
// into UTC-midnight Dates below. That keeps the day stable in any time zone.
const weekdayShort = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  timeZone: "UTC",
});
const dayMonth = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const fullDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

const asUtcDate = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`);

export type DayOption = {
  /** "YYYY-MM-DD" */
  date: string;
  /** "Today", "Tomorrow" or the short weekday ("Wed") */
  label: string;
  /** "2 Dec" */
  dayMonth: string;
  /** "Wednesday 2 December", for screen readers and headings */
  fullLabel: string;
};

/** The days offered by the date selector, starting today. */
export function dayOptions(today: string, count: number): DayOption[] {
  return Array.from({ length: count }, (_, offset) => {
    const date = addDays(today, offset);
    const instant = asUtcDate(date);
    const label =
      offset === 0
        ? "Today"
        : offset === 1
          ? "Tomorrow"
          : weekdayShort.format(instant);
    return {
      date,
      label,
      dayMonth: dayMonth.format(instant),
      fullLabel: fullDate.format(instant),
    };
  });
}

/**
 * A heading for a date relative to today: "Today", "Tomorrow", or
 * "Wednesday 2 December". `fullLabel` always has the full date.
 */
export function describeDay(
  date: string,
  today: string,
): { label: string; fullLabel: string } {
  const fullLabel = fullDate.format(asUtcDate(date));
  if (date === today) return { label: "Today", fullLabel };
  if (date === addDays(today, 1)) return { label: "Tomorrow", fullLabel };
  return { label: fullLabel, fullLabel };
}

/**
 * A compact day + time: "Today, 17:15", "Tomorrow, 13:00", "Wed 2 Dec, 13:00".
 * Used for "next screening" summaries.
 */
export function formatShortDayTime(instant: Date, today: string): string {
  const date = londonDateOf(instant);
  const day =
    date === today
      ? "Today"
      : date === addDays(today, 1)
        ? "Tomorrow"
        : `${weekdayShort.format(asUtcDate(date))} ${dayMonth.format(asUtcDate(date))}`;
  return `${day}, ${formatLondonTime(instant)}`;
}

/**
 * The note shared by every showtime in a group (e.g. all of a cinema's
 * Parasite screenings are "Korean with English subtitles"), or null. A shared
 * note is shown once for the group rather than repeated on every time.
 */
export function sharedNote(
  showtimes: Pick<Showtime, "notes">[],
): string | null {
  const first = showtimes[0]?.notes ?? null;
  if (first === null) return null;
  return showtimes.every((s) => s.notes === first) ? first : null;
}

export type Badge = {
  /** Stable key for React lists. */
  key: string;
  /** Short visible text, e.g. "SUB". */
  short: string;
  /** Full description for screen readers and tooltips, e.g. "Subtitled". */
  label: string;
  kind: "format" | "access";
};

const ACCESS_BADGES = [
  { flag: "subtitled", short: "SUB", label: "Subtitled" },
  {
    flag: "hardOfHearing",
    short: "CC",
    label: "Captioned for deaf and hard-of-hearing audiences",
  },
  { flag: "audioDescribed", short: "AD", label: "Audio described" },
  { flag: "relaxed", short: "Relaxed", label: "Relaxed screening" },
  { flag: "babyFriendly", short: "Baby", label: "Parent and baby screening" },
] as const;

/**
 * Badges for a showtime: formats first (IMAX, 35mm...), then accessibility.
 * Only flags reported as true are shown, never "not subtitled" (see ADR 0002).
 */
/**
 * What screen readers hear after a badge's visible short text, so the full
 * text is the visible text followed by its meaning (WCAG 2.5.3):
 * - "IMAX" → "" (the short text is the label);
 * - "Relaxed" → " screening" (the label continues the visible word);
 * - "SUB" → " (Subtitled)", "AD" → " (Audio described)" (abbreviations).
 */
export function badgeExpansion({
  short,
  label,
}: Pick<Badge, "short" | "label">): string {
  const s = short.toLowerCase();
  const l = label.toLowerCase();
  if (l === s) return "";
  if (l.startsWith(`${s} `)) return label.slice(short.length);
  return ` (${label})`;
}

export function showtimeBadges(showtime: Showtime): Badge[] {
  const formats: Badge[] = showtime.formats.map((id) => {
    const label = formatLabel(id);
    return { key: `format:${id}`, short: label, label, kind: "format" };
  });
  const access: Badge[] = ACCESS_BADGES.filter(
    ({ flag }) => showtime[flag],
  ).map(({ flag, short, label }) => ({
    key: `access:${flag}`,
    short,
    label,
    kind: "access",
  }));
  return [...formats, ...access];
}
