/**
 * Extra browser-test data, added to the isolated e2e database after the
 * development seed (by prepare-database.ts). Never used anywhere else.
 *
 * **Cinema-limit fixture:** the seed has only 7 cinemas, too few to reach
 * the 20-cinema selection limit. This adds 21 test cinemas in South West (a
 * region the seed doesn't use), each with one screening of a test film on
 * one day (three days ahead), so other tests, which use tomorrow and the
 * seed's Central cinemas, never see them in their results or filter lists.
 *
 * **Beyond-the-window fixture:** one more screening of the test film at the
 * first test cinema, 300 days ahead (`FAR_FIXTURE`). It's stored like any
 * other, but outside the seven-day browsing window, so pages must never
 * offer it: not as a date, a listing or a "Next screenings" link (Stage 6).
 *
 * **Paging fixture:** 18 more test films on the same day, one evening
 * screening each at the second test cinema: 16 "Paging Test Film NN" and
 * two films with the same title, "Twin Test Film" (created in slug order,
 * so the stable id tie-break puts `e2e-twin-a` first). With the seed's films
 * and the limit film, that day has more than 20 films: What's on has a
 * second page (Stage 7).
 *
 * **Films list fixture:** 30 more test films, "Films List Test Film NN",
 * each with one 18:NN screening at the last test cinema two days ahead
 * (`FILMS_LIST_FIXTURE`), so the Films list (48 per page, Stage 9) always
 * has a second page: at least 54 films in the window, even late in the
 * evening when weekday-only seed films may have dropped out. Other tests
 * don't look at that day without filters, or at that cinema on that day.
 *
 * Rows are marked like seed data (`origin` and `source` = "seed"), which
 * the e2e database's guard requires and which exempts them from the
 * freshness rule. Slugs start with `e2e-` so they're easy to recognise.
 */
import type { Sql } from "postgres";
import { titleKey } from "../src/domain/film-keys";
import { addDays, londonLocalToUtc } from "../src/domain/london-time";

export const LIMIT_FIXTURE = {
  area: "south-west",
  /** Days after today (London) with the fixture's screenings. */
  dayOffset: 3,
  film: { slug: "e2e-limit-test-film", title: "Limit Test Film" },
  cinemas: Array.from({ length: 21 }, (_, i) => {
    const n = String(i + 1).padStart(2, "0");
    return { slug: `e2e-limit-${n}`, name: `Test Cinema ${n}` };
  }),
} as const;

/** Extra films on the limit fixture's day, for pagination (Stage 7). */
export const PAGING_FIXTURE = {
  films: [
    ...Array.from({ length: 16 }, (_, i) => {
      const n = String(i + 1).padStart(2, "0");
      return { slug: `e2e-paging-${n}`, title: `Paging Test Film ${n}` };
    }),
    { slug: "e2e-twin-a", title: "Twin Test Film" },
    { slug: "e2e-twin-b", title: "Twin Test Film" },
  ],
} as const;

/** Extra films two days ahead, for the Films list's pages (Stage 9). */
export const FILMS_LIST_FIXTURE = {
  dayOffset: 2,
  /** The last test cinema (Test Cinema 21). */
  cinema: LIMIT_FIXTURE.cinemas[20],
  films: Array.from({ length: 30 }, (_, i) => {
    const n = String(i + 1).padStart(2, "0");
    return { slug: `e2e-films-list-${n}`, title: `Films List Test Film ${n}` };
  }),
} as const;

/** One screening far ahead, outside the browsing window. */
export const FAR_FIXTURE = { dayOffset: 300, time: "19:30" } as const;

/** The London date of the far screening. */
export function farFixtureDate(today: string): string {
  return addDays(today, FAR_FIXTURE.dayOffset);
}

/** The London date (YYYY-MM-DD) the fixture's screenings are on. */
export function limitFixtureDate(today: string): string {
  return addDays(today, LIMIT_FIXTURE.dayOffset);
}

export async function addLimitFixture(sql: Sql, today: string) {
  const date = limitFixtureDate(today);
  const { film } = LIMIT_FIXTURE;
  await sql.begin(async (tx) => {
    const [{ id: filmId }] = await tx<{ id: number }[]>`
      insert into films (slug, title, identity_key, kind, origin)
      values (${film.slug}, ${film.title}, ${titleKey(film.title)}, 'film', 'seed')
      returning id`;
    let firstVenueId: number | undefined;
    for (const cinema of LIMIT_FIXTURE.cinemas) {
      const [{ id: venueId }] = await tx<{ id: number }[]>`
        insert into venues (slug, name, area, neighbourhood, address, origin)
        values (${cinema.slug}, ${cinema.name}, ${LIMIT_FIXTURE.area},
                'Testville', '1 Test Street, London', 'seed')
        returning id`;
      firstVenueId ??= venueId;
      await tx`
        insert into venue_sources (venue_id, source, source_ref)
        values (${venueId}, 'seed', ${cinema.slug})`;
      const sourceRef = `${cinema.slug}/${film.slug}/${date}T20:00`;
      await tx`
        insert into screenings (venue_id, film_id, starts_at, source, source_ref, booking_url)
        values (${venueId}, ${filmId},
                ${londonLocalToUtc(date, "20:00").toISOString()}::timestamptz,
                'seed', ${sourceRef},
                ${`https://example.com/book?screening=${encodeURIComponent(sourceRef)}`})`;
    }
    // The paging films: one evening screening each at the second cinema.
    const secondVenueId = (
      await tx<{ id: number }[]>`
        select id from venues where slug = ${LIMIT_FIXTURE.cinemas[1].slug}`
    )[0].id;
    for (const [i, paging] of PAGING_FIXTURE.films.entries()) {
      const [{ id: pagingFilmId }] = await tx<{ id: number }[]>`
        insert into films (slug, title, identity_key, kind, origin)
        values (${paging.slug}, ${paging.title}, ${`title:${paging.slug}`}, 'film', 'seed')
        returning id`;
      const time = `20:${String(i).padStart(2, "0")}`;
      const ref = `${LIMIT_FIXTURE.cinemas[1].slug}/${paging.slug}/${date}T${time}`;
      await tx`
        insert into screenings (venue_id, film_id, starts_at, source, source_ref, booking_url)
        values (${secondVenueId}, ${pagingFilmId},
                ${londonLocalToUtc(date, time).toISOString()}::timestamptz,
                'seed', ${ref},
                ${`https://example.com/book?screening=${encodeURIComponent(ref)}`})`;
    }
    // The far screening (date-range fixture), at the first test cinema.
    const far = farFixtureDate(today);
    const farRef = `${LIMIT_FIXTURE.cinemas[0].slug}/${film.slug}/${far}T${FAR_FIXTURE.time}`;
    await tx`
      insert into screenings (venue_id, film_id, starts_at, source, source_ref, booking_url)
      values (${firstVenueId!}, ${filmId},
              ${londonLocalToUtc(far, FAR_FIXTURE.time).toISOString()}::timestamptz,
              'seed', ${farRef},
              ${`https://example.com/book?screening=${encodeURIComponent(farRef)}`})`;
  });
  console.log(
    `✓ e2e fixture: ${LIMIT_FIXTURE.cinemas.length} test cinemas (${LIMIT_FIXTURE.area}) on ${date}, ${PAGING_FIXTURE.films.length} paging films, one screening on ${farFixtureDate(today)}`,
  );
}

/** The Films list fixture (needs the limit fixture's cinemas). */
export async function addFilmsListFixture(sql: Sql, today: string) {
  const date = addDays(today, FILMS_LIST_FIXTURE.dayOffset);
  const { cinema, films } = FILMS_LIST_FIXTURE;
  await sql.begin(async (tx) => {
    const [{ id: venueId }] = await tx<{ id: number }[]>`
      select id from venues where slug = ${cinema.slug}`;
    for (const [i, film] of films.entries()) {
      const [{ id: filmId }] = await tx<{ id: number }[]>`
        insert into films (slug, title, identity_key, kind, origin)
        values (${film.slug}, ${film.title}, ${`title:${film.slug}`}, 'film', 'seed')
        returning id`;
      const time = `18:${String(i).padStart(2, "0")}`;
      const ref = `${cinema.slug}/${film.slug}/${date}T${time}`;
      await tx`
        insert into screenings (venue_id, film_id, starts_at, source, source_ref, booking_url)
        values (${venueId}, ${filmId},
                ${londonLocalToUtc(date, time).toISOString()}::timestamptz,
                'seed', ${ref},
                ${`https://example.com/book?screening=${encodeURIComponent(ref)}`})`;
    }
  });
  console.log(
    `✓ e2e fixture: ${films.length} Films list films at ${cinema.name} on ${date}`,
  );
}
