# London Cinema

Find films and screenings across London's cinemas in one place: what's on today,
where a film is showing, and a direct link to book.

> **Status:** early development. The project setup is in place, and features
> are being built step by step.

## Planned features

- **What's on:** screenings by date, across cinemas
- **Film pages:** details and every upcoming screening, grouped by cinema
- **Cinema pages:** address and that cinema's listings
- **Filters:** date, time of day, area, cinema, and format or accessibility
  (IMAX, 35mm, subtitled, relaxed, ...)
- **Search** by film title
- **Booking links** to the cinema's own site
- **Later: postcode search.** Find cinemas near a UK postcode. Our server looks
  the postcode up with [postcodes.io](https://postcodes.io) (free, open
  government data) and sorts venues by distance, using the coordinates
  already stored for each venue.

The first version covers the major chains (Cineworld, Odeon, Vue, Picturehouse
and Everyman). Independent cinemas come next.

## Tech stack

| Area            | Choice                                              |
| --------------- | --------------------------------------------------- |
| Framework       | Next.js 16 (App Router, React Server Components)    |
| Language        | TypeScript (strict)                                 |
| Styling         | Tailwind CSS v4                                     |
| Database        | PostgreSQL with Drizzle ORM (planned)               |
| Validation      | Zod, for all external data (planned)                |
| Testing         | Vitest                                              |
| Code quality    | ESLint, Prettier                                    |
| Hosting and CI  | Vercel and GitHub Actions (planned)                 |
| Package manager | pnpm, with a 7-day minimum release age for packages |

## Architecture

```
Clusterflick datasets ─┐
                       ├─► ingestion script ──► PostgreSQL ◄── Next.js website
TMDB API ──────────────┘   (scheduled)                         (read-only)
```

- **Ingestion is separate from the website.** A scheduled script fetches,
  validates and transforms listings, then writes them to the database. The
  website only reads from the database, so pages stay fast and visitors never
  trigger calls to outside services.
- **Data sources are swappable.** Each source implements a shared interface and
  converts its own format into the app's domain types. Transforms are pure
  functions, tested against saved real responses.
- **External data is validated at the boundary** with Zod, so a change in a
  source's format fails loudly and can't corrupt the database.

Key decisions are recorded as Architecture Decision Records in
[`docs/decisions/`](docs/decisions/):

- [0001: data source](docs/decisions/0001-data-source.md): why Clusterflick's
  open dataset rather than scraping the chains
- [0002: data model and sync](docs/decisions/0002-data-model-and-sync.md):
  identity across sources, flag meanings, and how changed or removed
  screenings are handled
- [0003: Clusterflick ingestion](docs/decisions/0003-clusterflick-ingestion.md):
  the 77 venues, regions and neighbourhoods, film identity and URLs, release
  tracking, and when deletions are allowed

Plans awaiting approval or a later phase are in
[`docs/plans/`](docs/plans/): ingestion operations (cleanup, `--accept-shrink`,
scheduled imports) and UI and performance with real data.

Current limitations and technical debt are tracked in
[`docs/known-limitations.md`](docs/known-limitations.md).

### Project structure

```
src/
├─ app/          # Next.js routes (thin: fetch data, render components)
├─ components/   # React UI components
├─ domain/       # core types and pure helpers, framework-free
├─ db/           # database schema and client
├─ queries/      # read-only database queries for the website
├─ ingest/       # data pipeline: sources → validate → transform → load
└─ config/       # validated environment variables and app configuration
docs/decisions/  # Architecture Decision Records
```

Each folder in `src/` has a short README describing its role and rules.

## Getting started

**Requirements:** Node 22 (see [`.nvmrc`](.nvmrc)), pnpm 10 and Docker
(Docker Desktop on macOS, for the local database).

```bash
nvm use                    # switch to the Node version in .nvmrc
pnpm install               # install dependencies
cp .env.example .env.local # local settings (defaults work with the Docker database)
pnpm db:up                 # start local PostgreSQL 18 on 127.0.0.1:5433
pnpm db:migrate            # create the tables
pnpm db:seed               # optional: fake listings for development
pnpm dev                   # http://localhost:3000
```

To reset the local database completely (this deletes all local data), run
`docker compose down -v`, then `pnpm db:up && pnpm db:migrate && pnpm db:seed`.

Seed data uses real venues and films but **invented screenings**, with dates
around today. `pnpm db:seed` refuses to run against anything but a local
database.

### Scripts

| Command              | What it does                                                                             |
| -------------------- | ---------------------------------------------------------------------------------------- |
| `pnpm dev`           | Start the development server                                                             |
| `pnpm build`         | Production build                                                                         |
| `pnpm lint`          | ESLint                                                                                   |
| `pnpm typecheck`     | TypeScript type check                                                                    |
| `pnpm test`          | Run tests once (`pnpm test:watch` to watch)                                              |
| `pnpm test:db`       | Database integration tests (on a separate `_test` database)                              |
| `pnpm test:e2e`      | Browser and accessibility tests (isolated `_e2e` database with seed data)                |
| `pnpm format`        | Format all files with Prettier                                                           |
| `pnpm check`         | Lint, type check, format check and tests                                                 |
| `pnpm db:up`         | Start the local database and wait until ready                                            |
| `pnpm db:down`       | Stop the local database (data is kept)                                                   |
| `pnpm db:logs`       | Follow the local database's logs                                                         |
| `pnpm db:check`      | Check the app can connect to the database                                                |
| `pnpm db:generate`   | Generate a SQL migration from schema changes                                             |
| `pnpm db:migrate`    | Apply pending migrations                                                                 |
| `pnpm db:studio`     | Browse the database in a local web UI                                                    |
| `pnpm db:seed`       | Fill the local database with fake data (re-runnable)                                     |
| `pnpm db:seed:clear` | Show which seed rows would be deleted (`--confirm` deletes them)                         |
| `pnpm ingest`        | Import listings from Clusterflick (`--dry-run` previews and rolls back)                  |
| `pnpm measure`       | Page weight and reachability against a production build (`docs/plans/ui-performance.md`) |

## Data and attribution

- Screening data from [Clusterflick](https://clusterflick.com), licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). London Cinema
  transforms and filters this data.
- Film details and images will come from [TMDB](https://www.themoviedb.org).
  This product uses the TMDB API but is not endorsed or certified by TMDB.

Times and availability can change, so always check with the cinema before you
go.
