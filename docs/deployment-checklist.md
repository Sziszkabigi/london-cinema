# Deployment checklist

Everything that must happen when London Cinema is first deployed. Items
marked **mandatory** block the release: don't make the site public until each
one is done and verified. Tick items in the pull request that deploys.

## 1. Absolute canonical URLs (mandatory)

Decided 2026-12-02 (Stage 4 review, option A): no `rel=canonical` tag until
the production domain exists, because Next.js needs an absolute URL
(`metadataBase`), and a relative one fails the build. Until this item is
done, `/?utm_source=x` is an indexable duplicate of `/`.

**Add:**

- [ ] `metadataBase: new URL("https://<production domain>")` in the root
      layout (`src/app/layout.tsx`), from configuration, not hard-coded per
      page.
- [ ] `alternates.canonical` in `generateMetadata` of:
  - What's on (`src/app/page.tsx`): `listingFiltersHref(filters, today)`;
  - film pages: `/films/<slug>` (parameterised versions point to the plain
    page; plan "Search engines");
  - cinema pages: `/cinemas/<slug>`;
  - `/films` and `/cinemas`: their own path.
- [ ] Built only from the canonical builders (`src/domain/listing-filters.ts`,
      `src/domain/listing-links.ts`): **never** from the request URL, so UTM
      parameters (`src/domain/tracking-params.ts`) and anything else in the
      request can never end up in a canonical URL.
- [ ] Unit tests for the canonical paths, and browser tests for the tags.

**Verify on the deployed site** (every check must pass):

- [ ] Each page has exactly one `<link rel="canonical">`, an absolute `https://`
      URL on the production domain (no `localhost`, preview or `http` URL):
      `curl -s https://<domain>/ | grep -o '<link rel="canonical"[^>]*>'`.
- [ ] With UTMs: `/?area=central&utm_source=test&utm_medium=email` →
      canonical `https://<domain>/?area=central` (no `utm_`).
- [ ] Non-canonical requests redirect first (307) to the canonical URL (plus
      UTMs), and that page's canonical has no UTMs.
- [ ] `/films/<slug>?date=…&area=…` → canonical `https://<domain>/films/<slug>`;
      the same for cinema pages.
- [ ] Filtered, dated and paginated pages still send
      `robots: noindex, follow`; plain pages are indexable.
- [ ] A URL inspection in Google Search Console shows the expected
      user-declared canonical for `/`, one film page and one cinema page.

## 2. SEO review before launch

- [ ] **Indexing of paginated pages** (recorded in Stage 9). Today:
  - `/films`, `/cinemas`, film and cinema pages without parameters are
    indexable;
  - every paginated, searched, filtered or dated page (`/films?page=2`,
    `/films?q=…`, `/?page=2`, `/films/<slug>?date=…&page=2`, …) sends
    `robots: noindex, follow`. Their links are plain links, so crawlers
    still follow them and reach every film and cinema page.

  **Decide** whether that's still right for launch, chiefly for the Films
  list's pages 2 and later, which hold films not on page 1:
  - **keep `noindex, follow`** and rely on links plus `sitemap.xml` listing
    every film page with screenings (recommended to start with); or
  - **index the list pages** (`/films?page=N` indexable, each with a
    self-referencing canonical; never canonicalised to page 1). Google no
    longer uses `rel=prev/next`.

  **Verify** in Google Search Console after launch that film pages linked
  only from later list pages are discovered and indexed.

## 3. Other items recorded elsewhere

- [ ] `sitemap.xml` and `robots.txt` (need the production domain;
      `docs/known-limitations.md`, "Deployment").
- [ ] Caching: decide between `unstable_cache`, Cache Components and CDN
      caching (every database page renders per request until then).
- [ ] Database driver for Neon (postgres.js through the pooler, or Neon's
      serverless driver).
- [ ] Apply pending migrations deliberately before the first import
      (`pnpm ingest` refuses while any are pending).
- [ ] Scheduled imports: enable `.github/workflows/ingest.yml` (repository
      variable `SCHEDULED_INGEST=enabled` and a `production` environment with
      the `DATABASE_URL` secret; `docs/plans/ingestion-operations.md`, §4).
- [ ] Commercial-use check of the hosting and TMDB terms (non-commercial
      plans).
