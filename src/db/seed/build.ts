import { addDays, dayOfWeek, londonLocalToUtc } from "@/domain/london-time";
import { screeningVariant } from "@/domain/screening-variant";
import {
  type AccessibilityFlags,
  SEED_FIRST_DAY_OFFSET,
  SEED_LAST_DAY_OFFSET,
  type SeedProgrammeEntry,
} from "./data";

/** A concrete screening, still referring to venue and film by slug. */
export type SeedScreening = AccessibilityFlags & {
  venueSlug: string;
  filmSlug: string;
  startsAt: Date;
  screen: string;
  bookingUrl: string;
  soldOut: boolean;
  formats: string[];
  notes: string | null;
  /**
   * Stable id within the "seed" source: venue/film/date+time/variant. Like
   * real data, never the screen (ADR 0003, decision 5).
   */
  sourceRef: string;
};

const NO_FLAGS: AccessibilityFlags = {
  subtitled: false,
  audioDescribed: false,
  hardOfHearing: false,
  relaxed: false,
  babyFriendly: false,
};

/**
 * Expands the recurring programme into individual screenings for the seed
 * window around `today` (a London "YYYY-MM-DD" date).
 *
 * Pure and deterministic: the same `today` always gives the same result, with
 * no randomness, so seeding is reproducible and easy to test.
 */
export function buildSeedScreenings(
  today: string,
  programme: SeedProgrammeEntry[],
): SeedScreening[] {
  const screenings: SeedScreening[] = [];

  for (
    let dayOffset = SEED_FIRST_DAY_OFFSET;
    dayOffset <= SEED_LAST_DAY_OFFSET;
    dayOffset++
  ) {
    const date = addDays(today, dayOffset);
    const weekday = dayOfWeek(date);

    for (const entry of programme) {
      if (entry.weekdays && !entry.weekdays.includes(weekday)) continue;

      for (const time of entry.times) {
        const flags = { ...NO_FLAGS, ...entry.flags };
        const variant = screeningVariant({
          ...flags,
          formats: entry.formats ?? [],
        });
        const sourceRef = `${entry.venue}/${entry.film}/${date}T${time}/${variant}`;
        screenings.push({
          ...flags,
          venueSlug: entry.venue,
          filmSlug: entry.film,
          startsAt: londonLocalToUtc(date, time),
          screen: entry.screen,
          // example.com is reserved for examples, so a fake booking link can
          // never send anyone to a real ticketing page.
          bookingUrl: `https://example.com/book?screening=${encodeURIComponent(sourceRef)}`,
          soldOut:
            entry.soldOut?.some(
              (s) => s.dayOffset === dayOffset && s.time === time,
            ) ?? false,
          formats: entry.formats ?? [],
          notes: entry.notes ?? null,
          sourceRef,
        });
      }
    }
  }

  return screenings;
}
