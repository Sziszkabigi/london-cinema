# components

Reusable React UI components (screening lists, film cards, filters, ...).

- `layout/`: site-wide chrome: `SiteHeader`, `NavLink`, `SiteFooter`.
- `ui/`: small generic building blocks: `Container`, `PageHeading`,
  `EmptyState`.
- Feature folders (`listings/`, `films/`, ...) are added as features are built.

**Rules**

- Components receive data through props. They don't query the database or call
  APIs themselves. Pages in `src/app` fetch the data and pass it down.
- Server Components by default. Add `"use client"` only for interactivity, and
  keep those components as small as possible (e.g. `NavLink` only highlights
  the active page).
- Style only with the design tokens in `src/app/globals.css` (`bg-background`,
  `bg-surface`, `border-line`, `text-foreground`, `text-muted`, `text-gold`,
  `font-display`, `font-sans`). No hex colours in components.
- Keep the look minimal: no heavy gradients, shadows or decoration. Gold is
  for accents (active states, highlights, primary actions, focus).
- File names are kebab-case (`site-header.tsx`). Components are named
  exports in PascalCase (`SiteHeader`).
