/**
 * Seed data for local development: real London venues and real films, with
 * INVENTED screenings. It's illustrative, not authoritative (certificates and
 * runtimes may differ slightly from official records), and it must never reach
 * production (see ./safety.ts).
 *
 * Film overviews are our own one-line descriptions, not TMDB text, because
 * TMDB content is only used through the API in Phase 5. Poster paths are left
 * empty for the same reason.
 */

import type { RegionId } from "@/domain/regions";

export { SEED_SOURCE } from "@/domain/sources";

export type SeedVenue = {
  slug: string;
  name: string;
  chain: string | null;
  /** Region id (ADR 0003). */
  area: RegionId;
  neighbourhood: string;
  address: string;
  latitude: number;
  longitude: number;
  websiteUrl: string;
};

export type SeedFilm = {
  slug: string;
  title: string;
  tmdbId: number | null;
  releaseYear: number | null;
  runtimeMinutes: number | null;
  certificate: string | null;
  overview: string;
};

export type AccessibilityFlags = {
  subtitled: boolean;
  audioDescribed: boolean;
  hardOfHearing: boolean;
  relaxed: boolean;
  babyFriendly: boolean;
};

/**
 * A recurring screening pattern: this film, at this venue, at these London
 * times, on every day in the seed window (or only on certain weekdays).
 */
export type SeedProgrammeEntry = {
  venue: string;
  film: string;
  /** London wall-clock start times, "HH:MM". */
  times: string[];
  /** Only on these weekdays (0 = Sunday ... 6 = Saturday). Default: every day. */
  weekdays?: number[];
  screen: string;
  formats?: string[];
  flags?: Partial<AccessibilityFlags>;
  notes?: string;
  /** Mark specific screenings as sold out: day offset from today plus time. */
  soldOut?: { dayOffset: number; time: string }[];
};

/**
 * Seed window, as day offsets from today (London date). Yesterday is included,
 * so pages can be checked to hide past screenings correctly.
 */
export const SEED_FIRST_DAY_OFFSET = -1;
export const SEED_LAST_DAY_OFFSET = 7;

const WEEKEND = [0, 6];

export const SEED_VENUES: SeedVenue[] = [
  {
    slug: "cineworld-leicester-square",
    name: "Cineworld Leicester Square",
    chain: "cineworld",
    area: "central",
    neighbourhood: "Leicester Square",
    address: "5 Leicester Square, London WC2H 7NA",
    latitude: 51.5103,
    longitude: -0.1301,
    websiteUrl: "https://www.cineworld.co.uk",
  },
  {
    slug: "odeon-luxe-leicester-square",
    name: "ODEON Luxe Leicester Square",
    chain: "odeon",
    area: "central",
    neighbourhood: "Leicester Square",
    address: "24-26 Leicester Square, London WC2H 7JY",
    latitude: 51.5105,
    longitude: -0.129,
    websiteUrl: "https://www.odeon.co.uk",
  },
  {
    slug: "vue-islington",
    name: "Vue Islington",
    chain: "vue",
    area: "central",
    neighbourhood: "Islington",
    address: "36 Parkfield Street, London N1 0PS",
    latitude: 51.534,
    longitude: -0.1063,
    websiteUrl: "https://www.myvue.com",
  },
  {
    slug: "picturehouse-central",
    name: "Picturehouse Central",
    chain: "picturehouse",
    area: "central",
    neighbourhood: "Piccadilly Circus",
    address: "Shaftesbury Avenue & Great Windmill Street, London W1D 7DH",
    latitude: 51.5109,
    longitude: -0.1343,
    websiteUrl: "https://www.picturehouses.com",
  },
  {
    slug: "everyman-kings-cross",
    name: "Everyman King's Cross",
    chain: "everyman",
    area: "central",
    neighbourhood: "King's Cross",
    address: "14-18 Handyside Street, London N1C 4DN",
    latitude: 51.5375,
    longitude: -0.125,
    websiteUrl: "https://www.everymancinema.com",
  },
  {
    slug: "prince-charles-cinema",
    name: "The Prince Charles Cinema",
    chain: null,
    area: "central",
    neighbourhood: "Leicester Square",
    address: "7 Leicester Place, London WC2H 7BY",
    latitude: 51.5113,
    longitude: -0.1306,
    websiteUrl: "https://princecharlescinema.com",
  },
  {
    slug: "bfi-southbank",
    name: "BFI Southbank",
    chain: null,
    area: "central",
    neighbourhood: "South Bank",
    address: "Belvedere Road, South Bank, London SE1 8XT",
    latitude: 51.5069,
    longitude: -0.115,
    websiteUrl: "https://whatson.bfi.org.uk",
  },
];

export const SEED_FILMS: SeedFilm[] = [
  {
    slug: "alien-1979",
    title: "Alien",
    tmdbId: 348,
    releaseYear: 1979,
    runtimeMinutes: 117,
    certificate: "15",
    overview:
      "A deep-space crew answers a distress call and brings something back on board.",
  },
  {
    slug: "the-godfather-1972",
    title: "The Godfather",
    tmdbId: 238,
    releaseYear: 1972,
    runtimeMinutes: 175,
    certificate: "15",
    overview:
      "The ageing head of a crime family hands power to his reluctant son.",
  },
  {
    slug: "spirited-away-2001",
    title: "Spirited Away",
    tmdbId: 129,
    releaseYear: 2001,
    runtimeMinutes: 125,
    certificate: "PG",
    overview:
      "A girl wanders into a world of spirits and must work to free her parents.",
  },
  {
    slug: "pulp-fiction-1994",
    title: "Pulp Fiction",
    tmdbId: 680,
    releaseYear: 1994,
    runtimeMinutes: 154,
    certificate: "18",
    overview:
      "Interlocking stories of hitmen, a boxer and a gangster's wife in Los Angeles.",
  },
  {
    slug: "the-matrix-1999",
    title: "The Matrix",
    tmdbId: 603,
    releaseYear: 1999,
    runtimeMinutes: 136,
    certificate: "15",
    overview: "A hacker learns that the world he knows is a simulation.",
  },
  {
    slug: "parasite-2019",
    title: "Parasite",
    tmdbId: 496243,
    releaseYear: 2019,
    runtimeMinutes: 132,
    certificate: "15",
    overview: "A struggling family schemes its way into a wealthy household.",
  },
  {
    slug: "paddington-2-2017",
    title: "Paddington 2",
    tmdbId: 346648,
    releaseYear: 2017,
    runtimeMinutes: 104,
    certificate: "PG",
    overview:
      "A bear from darkest Peru is framed for the theft of a pop-up book.",
  },
  {
    slug: "dune-part-two-2024",
    title: "Dune: Part Two",
    tmdbId: 693134,
    releaseYear: 2024,
    runtimeMinutes: 166,
    certificate: "12A",
    overview:
      "Paul Atreides unites with the Fremen in a war for the desert planet.",
  },
  {
    // A screening that will never match TMDB: exercises the nullable tmdb_id.
    slug: "secret-screening",
    title: "Secret Screening",
    tmdbId: null,
    releaseYear: null,
    runtimeMinutes: null,
    certificate: null,
    overview: "A mystery film, revealed when the lights go down.",
  },
];

export const SEED_PROGRAMME: SeedProgrammeEntry[] = [
  // Cineworld Leicester Square: premium formats, a relaxed family screening.
  {
    venue: "cineworld-leicester-square",
    film: "dune-part-two-2024",
    times: ["13:00", "17:15", "20:45"],
    screen: "IMAX",
    formats: ["imax"],
    soldOut: [{ dayOffset: 0, time: "20:45" }],
  },
  {
    venue: "cineworld-leicester-square",
    film: "the-matrix-1999",
    times: ["18:30"],
    screen: "4DX",
    formats: ["4dx"],
  },
  {
    venue: "cineworld-leicester-square",
    film: "paddington-2-2017",
    times: ["13:15"],
    weekdays: WEEKEND,
    screen: "3",
  },
  {
    venue: "cineworld-leicester-square",
    film: "paddington-2-2017",
    times: ["10:00"],
    weekdays: [6],
    screen: "3",
    flags: { relaxed: true },
    notes: "Relaxed screening: lights up, sound down",
  },

  // ODEON Luxe Leicester Square: Dolby Cinema, audio-described screening.
  {
    venue: "odeon-luxe-leicester-square",
    film: "dune-part-two-2024",
    times: ["14:00", "19:00"],
    screen: "1",
    formats: ["dolby-cinema"],
  },
  {
    venue: "odeon-luxe-leicester-square",
    film: "dune-part-two-2024",
    times: ["18:00"],
    weekdays: [2],
    screen: "2",
    flags: { audioDescribed: true },
  },
  {
    venue: "odeon-luxe-leicester-square",
    film: "the-matrix-1999",
    times: ["21:15"],
    weekdays: [5, 6],
    screen: "2",
  },

  // Vue Islington: subtitled foreign-language film, a captioned screening.
  {
    venue: "vue-islington",
    film: "dune-part-two-2024",
    times: ["17:00", "20:15"],
    screen: "1",
  },
  {
    venue: "vue-islington",
    film: "dune-part-two-2024",
    times: ["18:00"],
    weekdays: [4],
    screen: "5",
    flags: { hardOfHearing: true },
    notes: "Captioned for deaf and hard-of-hearing audiences",
  },
  {
    venue: "vue-islington",
    film: "paddington-2-2017",
    times: ["11:00", "14:30"],
    screen: "4",
  },
  {
    venue: "vue-islington",
    film: "parasite-2019",
    times: ["20:30"],
    screen: "6",
    flags: { subtitled: true },
    notes: "Korean with English subtitles",
  },

  // Picturehouse Central: subtitled and dubbed versions, a parent-and-baby show.
  {
    venue: "picturehouse-central",
    film: "parasite-2019",
    times: ["15:45", "18:15"],
    screen: "2",
    flags: { subtitled: true },
    notes: "Korean with English subtitles",
  },
  {
    venue: "picturehouse-central",
    film: "parasite-2019",
    times: ["10:30"],
    weekdays: [3],
    screen: "2",
    flags: { subtitled: true, babyFriendly: true },
    notes: "Big Scream: for parents with babies under one",
  },
  {
    venue: "picturehouse-central",
    film: "spirited-away-2001",
    times: ["13:00"],
    screen: "4",
    flags: { subtitled: true },
    notes: "Japanese with English subtitles",
  },
  {
    venue: "picturehouse-central",
    film: "spirited-away-2001",
    times: ["11:00"],
    weekdays: WEEKEND,
    screen: "4",
    notes: "English-language version",
  },
  {
    venue: "picturehouse-central",
    film: "the-godfather-1972",
    times: ["19:00"],
    weekdays: [0],
    screen: "1",
    notes: "Sunday Classics",
  },

  // Everyman King's Cross: Baby Club.
  {
    venue: "everyman-kings-cross",
    film: "dune-part-two-2024",
    times: ["16:30", "20:00"],
    screen: "1",
    soldOut: [{ dayOffset: 1, time: "20:00" }],
  },
  {
    venue: "everyman-kings-cross",
    film: "paddington-2-2017",
    times: ["12:00"],
    weekdays: WEEKEND,
    screen: "2",
  },
  {
    venue: "everyman-kings-cross",
    film: "paddington-2-2017",
    times: ["10:30"],
    weekdays: [2],
    screen: "2",
    flags: { babyFriendly: true },
    notes: "Everyman Baby Club",
  },

  // The Prince Charles Cinema: 35mm repertory and a secret screening.
  {
    venue: "prince-charles-cinema",
    film: "alien-1979",
    times: ["18:45"],
    screen: "Downstairs",
    formats: ["35mm"],
  },
  {
    venue: "prince-charles-cinema",
    film: "pulp-fiction-1994",
    times: ["21:00"],
    weekdays: [5, 6],
    screen: "Downstairs",
    formats: ["35mm"],
  },
  {
    venue: "prince-charles-cinema",
    film: "the-matrix-1999",
    times: ["16:00"],
    screen: "Upstairs",
  },
  {
    venue: "prince-charles-cinema",
    film: "the-godfather-1972",
    times: ["14:00"],
    weekdays: [0],
    screen: "Downstairs",
    formats: ["35mm"],
    notes: "+ introduction",
  },
  {
    venue: "prince-charles-cinema",
    film: "secret-screening",
    times: ["20:30"],
    weekdays: [4],
    screen: "Upstairs",
  },

  // BFI Southbank: introductions, a panel, a captioned classic.
  {
    venue: "bfi-southbank",
    film: "alien-1979",
    times: ["20:30"],
    weekdays: [1, 3],
    screen: "NFT1",
    notes: "+ introduction by a BFI programmer",
  },
  {
    venue: "bfi-southbank",
    film: "spirited-away-2001",
    times: ["14:00"],
    weekdays: WEEKEND,
    screen: "NFT2",
    flags: { subtitled: true },
    notes: "Japanese with English subtitles",
  },
  {
    venue: "bfi-southbank",
    film: "the-godfather-1972",
    times: ["17:30"],
    weekdays: [2, 4],
    screen: "NFT1",
    flags: { hardOfHearing: true },
    notes: "Captioned",
  },
  {
    venue: "bfi-southbank",
    film: "parasite-2019",
    times: ["19:00"],
    weekdays: [5],
    screen: "NFT3",
    flags: { subtitled: true },
    notes: "+ panel discussion",
  },
];
