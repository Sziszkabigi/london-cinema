# 1. Use Clusterflick's open dataset as the primary listings source

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

London Cinema needs up-to-date screening times for London cinemas, starting
with the major chains (Vue, Odeon, Cineworld, Picturehouse, Everyman) and later
independents such as the BFI and the Prince Charles Cinema.

No chain offers a public developer API. We looked at three options.

1. **Commercial showtime APIs** (International Showtimes, MovieGlu, Film
   Chase): paid, or free tiers far too small for daily listings. The project
   aims to use only free services.
2. **Reading the chains' own websites.** Their sites load listings from
   internal JSON APIs. Tests on 2026-11-30:
   - **Cineworld** (Boxoffice API behind `/api/gatsby-source-boxofficeapi/`)
     returned a Cloudflare `403` to a single plain request, even from a home
     connection. Its older `data-api-service` endpoint returns `404`.
   - **Odeon** (Vista OCAPI) returned a Cloudflare JavaScript challenge on every
     page.

   Both chains have deliberately put bot protection in front of this data.
   Getting past it would mean stealth browsers built to avoid bot detection.
   That works against the operators' clear intent, likely breaks their terms of
   use, and needs constant maintenance.

3. **[Clusterflick](https://clusterflick.com)'s published dataset**: an
   open-source London cinema aggregator (about 520 venues) that publishes
   per-venue JSON, updated several times a day, under **CC BY 4.0**. It covers
   all five chains (Cineworld 12, Odeon 19, Vue 15, Picturehouse 11, Everyman 17
   venues as of 2026-11-30), plus the BFI and the Prince Charles Cinema. Each
   showing includes time, screen, booking URL, and accessibility and format
   flags.

## Decision

Use Clusterflick's per-venue JSON datasets
(`https://clusterflick.com/datasets/`) as the primary source of listings.

- Credit it as the licence requires ("Screening data from Clusterflick (CC BY
  4.0)", linked), and say that we transform the data.
- Drop the `themoviedb` fields from its data. They come from TMDB and are
  excluded from Clusterflick's licence. We fetch film details from TMDB with our
  own API key, using the TMDB id only as a join key.
- Keep every data source behind a shared `ListingsSource` interface, so other
  sources can be added without changing the database or UI.

## Consequences

- **Good:** legal, free and stable access with no scraping arms race. Ingestion
  is plain HTTP, so it can run on GitHub Actions.
- **Good:** we get Clusterflick's normalisation and film matching for free.
- **Bad:** we depend on a third party. Its schema is "stable in practice but not
  frozen" and comes with no warranty. Mitigations: validate everything with Zod
  so a format change fails loudly, and keep sources swappable.
- **Bad:** some details are missing, such as ticket prices.
- **Later:** add our own sources where access is open. Candidates are a Vue
  showings endpoint seen in browser DevTools (subject to Vue's terms, and not yet
  tested with a plain request) and independent cinemas without bot protection.
  Each would get its own ADR.
