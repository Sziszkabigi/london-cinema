# components

Reusable React UI components (screening lists, film cards, filters, ...).

- `layout/`: site-wide chrome: `SiteHeader`, `NavLink`, `SiteFooter`.
- `ui/`: small generic building blocks: `Container`, `PageHeading`,
  `EmptyState` and `Badge`. (Skeleton placeholders were removed in Stage 1b:
  pages render completely before they're sent, so they also work without
  JavaScript.)
- `films/`: `FilmPoster` (a typographic placeholder until TMDB posters arrive
  in Phase 5), `FilmMeta` (year · runtime · certificate), `FilmShowingCard`
  (a Films page item) and `FilmSearch` (title search form).
- `cinemas/`: `VenueCard` (a Cinemas page item).
- `ui/SearchField`: the shared look of search forms (icon, input, gold
  button).
  - `size="small"` shows an initial on mobile (listing cards).
  - `size="large"` always shows the title (film page).
- `listings/`: the What's on building blocks:
  - Every link that carries selections comes from
    `src/domain/listing-links.ts` (What's on, film and cinema pages, chips,
    empty states).
  - `FilterChipList` and `ActiveFilters` (`filter-chips.tsx`): removable
    chips (plain links); `ActiveFilters` adds "Show all" (cinema
    pages).
  - `SearchBar` and `FilterBar` (client): real GET forms that work without
    JavaScript. With JavaScript, they navigate client-side to the canonical
    URL (`listingFiltersHref`); without it, the page redirects there.
    Search applies on Enter.
  - `FilterBar`: Area → Cinema → Time → Format.
    - Area and Cinema are `MultiSelectMenu`s with checkboxes; the Cinema
      list is limited to the selected areas, grouped by region, and has a
      search box that only narrows the list. At most 20 cinemas.
    - Desktop applies changes after 400 ms. On mobile the filters sit
      behind a "Filters (n)" toggle and apply with "Show results".
    - Changes made before hydration (a slow device, or a busy CI machine)
      are read from the form once React is ready and applied as usual;
      the browser test holds back the JavaScript to check this. Desktop
      or mobile is decided at the moment of each change (`matchMedia`), not
      from state that's briefly wrong just after hydration.
    - The same goes for a menu opened before hydration (`<details>` opens
      natively): once React is ready it becomes the open menu, so the
      content under it is made inert and Escape and a click outside close
      it. The cinema search box is uncontrolled, so text typed before
      hydration stays and narrows the list. A tap on the mobile "Filters"
      toggle before hydration does nothing (the panel stays closed and
      consistent); tapping again works.
    - Applied areas and cinemas are removable chips (plain links).
  - `MultiSelectMenu` (client): a `<details>` dropdown styled like the
    selects. Escape closes it and returns focus; a click or Tab outside
    closes it. It floats over the page from md up only with JavaScript
    (`data-dropdown-panel` in globals.css). While it floats, `FilterBar`
    makes the content it can cover (`data-dropdown-underlay`: the chips row
    and the results) `inert`, like the page under a native `<select>`, so
    no partly covered link is left too small to hit (WCAG 2.5.8) and a
    click outside only closes the menu.
  - `HiddenFilterInputs`: carries the other filters through a no-JS submit.
  - `DateSelector({ selectedDate, today, range, hrefForDate })`: generic,
    used by What's on and cinema pages. The seven days of the browsing
    window (`src/domain/date-range.ts`) as plain links that keep the
    page's selections; nothing else, so it works the same without
    JavaScript.
    - One list of seven links at every size (Stage 10; it used to be
      two, one hidden by CSS). `DateScroller` renders it.
    - Mobile and tablet: a scrolling row (`DateScroller` keeps the
      selected day in view).
    - Desktop (lg and up): the same list stops scrolling; the seven days
      in one row.
    - No calendar, by product decision; the plan's Stage 6 describes how
      to add one.
  - `Pagination`: page links for What's on, film pages and the Films list
    ("Showing 21–40 of 71 films", "… of 66 cinemas", previous, numbers,
    next); plain links that keep every filter (on the Films list, the
    search).
  - `MoreCinemas` (client): "Show all cinemas (N more)" on a film card,
    only when cinemas are hidden. A link to the film page without
    JavaScript; with it, loads the rest in place from the read-only route,
    focuses the first added cinema and announces how many were added.
  - `ShowtimeList`: a row of showtime buttons; a shared note is shown once.
    Showtime buttons, badges, notes and cinema rows use component classes
    (`.showtime`, `.badge`, `.venue-row`, … in `globals.css`), because
    they repeat hundreds of times per page; change their look there. So
    do film cards (`.film-card`, `.film-showing`), their titles
    (`.film-title`), details (`.film-meta`) and posters (`.poster`; its
    gold rule is `::before`), repeated 20–48 times per page (Stage 10),
    and date pills (`.date-pill`), page links (`.page-link`), chips
    (`.chip`), the filters' checkbox rows (`.check-row`; a disabled row is
    muted through `:has(> :disabled)`) and cinema cards (`.venue-card`).
    The selected day and current page are gold through `aria-current`.
    Each component class is exactly the utilities it replaced; a
    bookable time is `a.showtime` and list items are `.showtimes > li`,
    with no class of their own.
  - `FilmListingCard`: `variant="venue"` on a cinema's page, which leaves
    out the cinema name and uses a smaller poster.
  - `DatePill`: one day link.
  - `FilmListingCard`: poster plus showtimes grouped by cinema. Its `links`
    prop builds the film (and cinema) links with the page's selections.
  - `VenueShowtimes`: one cinema's times; a note shared by all of them is
    shown once.
  - `ShowtimeButton`: a booking link in a new tab, or a non-link "Sold out".
    Fixed height: the time, then one reserved badge line (badges never wrap).
    A note that isn't shared by the group shows as a caption below.
  - `WhatsOnEmptyState`: explains why nothing is showing and offers the next
    step.

**Rules**

- Components receive data through props. They don't query the database or call
  APIs themselves. Pages in `src/app` fetch the data and pass it down.
- Server Components by default. Add `"use client"` only for interactivity, and
  keep those components as small as possible (e.g. `NavLink` only highlights
  the active page).
- Client Components get their data as props from the server (e.g. the current
  filters). They never import from `src/queries`, not even types; shared
  types live in `src/domain`.
- Progressive enhancement: forms and links must work without JavaScript.
  JavaScript only makes them smoother.
- Style only with the design tokens in `src/app/globals.css` (`bg-background`,
  `bg-surface`, `border-line`, `text-foreground`, `text-muted`, `text-gold`,
  `font-display`, `font-sans`). No hex colours in components.
- Keep the look minimal: no heavy gradients, shadows or decoration. Gold is
  for accents (active states, highlights, primary actions, focus). In badges,
  gold outlines mark formats, neutral outlines mark accessibility.
- Display formatting (times, runtimes, date labels, badges) comes from
  `src/domain/display.ts`, never ad hoc in components. Times are always shown
  in London time.
- Accessibility:
  - Abbreviations (SUB, AD, CC) carry a full screen-reader label.
  - Links that open a new tab say so.
  - Status is never shown by colour or strikethrough alone ("Sold out" is
    written out).
  - Headings follow the page outline (h1 page, then h2 section, then h3 card).
- File names are kebab-case (`site-header.tsx`). Components are named
  exports in PascalCase (`SiteHeader`).
