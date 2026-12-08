/**
 * `pnpm measure`: page weight, DOM size and timing for a fixed set of pages,
 * including the worst cases in the current data, compared with the targets
 * in docs/plans/ui-performance.md.
 *
 *   pnpm measure                              table + targets
 *   pnpm measure --json docs/plans/measurements/x.json   also save the results
 *   pnpm measure --compare docs/plans/measurements/baseline.json
 *   pnpm measure --reachability               crawl the site and check that
 *                                             every screening's booking link
 *                                             in the 7-day window is reachable,
 *                                             and every film in the window is
 *                                             linked from the Films list's pages
 *   --base http://localhost:3001              the server to measure (default)
 *   --runs 3                                  timed requests per page (median)
 *
 * Measure a production build (`pnpm build && pnpm start -p 3001`), not
 * `pnpm dev`. Reads the database only to pick the worst-case pages and the
 * expected booking links; it never writes.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { sql } from "drizzle-orm";
import { closeDb, getDb } from "@/db/client";
import { BROWSING_DAYS } from "@/domain/date-range";
import {
  crawlablePath,
  extractHrefs,
  extractScriptSrcs,
  formatBytes,
  measureHtml,
  type PageMetrics,
} from "./lib/page-metrics";

type Args = {
  base: string;
  runs: number;
  json?: string;
  compare?: string;
  reachability: boolean;
};

type PageResult = PageMetrics & {
  label: string;
  path: string;
  ms: number;
  status: number;
};

type Report = {
  measuredAt: string;
  base: string;
  pages: PageResult[];
  javascript: { files: number; gzipBytes: number };
};

/** Targets from docs/plans/ui-performance.md, by page label. */
const TARGETS: Record<
  string,
  { html: number; gzip: number; elements: number }
> = {
  "whats-on busiest day": { html: 600_000, gzip: 60_000, elements: 4_000 },
  "film busiest film-day": { html: 600_000, gzip: 60_000, elements: 4_000 },
  "films list": { html: 400_000, gzip: 40_000, elements: 2_500 },
};
const JS_TARGET_GZIP = 200_000;
const TIME_TARGET_MS = 250;

function parseArgs(argv: string[]): Args {
  const args: Args = {
    base: "http://localhost:3001",
    runs: 3,
    reachability: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--base") args.base = argv[++i];
    else if (a === "--runs") args.runs = Math.max(1, Number(argv[++i]) || 3);
    else if (a === "--json") args.json = argv[++i];
    else if (a === "--compare") args.compare = argv[++i];
    else if (a === "--reachability") args.reachability = true;
    else throw new Error(`Unknown option: ${a}`);
  }
  return args;
}

/**
 * "Now" for every query, from this process's clock rather than the
 * database's, as the app's queries take `now` as a parameter. A run with a
 * pinned clock (e2e/clock.mjs, e.g. to compare measurements on the same
 * data) then agrees with the server it measures.
 */
const NOW_TEXT = `'${new Date().toISOString()}'::timestamptz`;
const NOW = sql.raw(NOW_TEXT);

/** Visible screenings: the same rule as src/queries/freshness.ts. */
const VISIBLE = sql.raw(`(s.source = 'seed' or exists (
  select 1 from venue_sources vs
  where vs.venue_id = s.venue_id and vs.source = s.source
    and vs.last_complete_sync_at >= ${NOW_TEXT} - interval '3 days'))`);

/**
 * Screenings in the seven-day browsing window (src/domain/date-range.ts):
 * before London midnight after today + 6. The UI offers nothing later, so
 * worst cases and the reachability target are measured within it.
 */
const IN_WINDOW = sql.raw(
  `(s.starts_at < (((${NOW_TEXT} at time zone 'Europe/London')::date + ${BROWSING_DAYS})::timestamp at time zone 'Europe/London'))`,
);

async function rows<T>(query: ReturnType<typeof sql>): Promise<T[]> {
  return (await getDb().execute(query)) as unknown as T[];
}

/** The pages to measure, including today's worst cases in the data. */
async function pagesToMeasure(): Promise<{ label: string; path: string }[]> {
  const [{ tomorrow }] = await rows<{ tomorrow: string }>(
    sql`select to_char((${NOW} at time zone 'Europe/London')::date + 1, 'YYYY-MM-DD') as tomorrow`,
  );
  const [busiestDay] = await rows<{ day: string }>(sql`
    select to_char((s.starts_at at time zone 'Europe/London')::date, 'YYYY-MM-DD') as day
    from screenings s where s.starts_at >= ${NOW} and ${VISIBLE} and ${IN_WINDOW}
    group by 1 order by count(*) desc, 1 limit 1`);
  const [busiestFilm] = await rows<{ slug: string; day: string }>(sql`
    select f.slug, to_char((s.starts_at at time zone 'Europe/London')::date, 'YYYY-MM-DD') as day
    from screenings s join films f on f.id = s.film_id
    where s.starts_at >= ${NOW} and ${VISIBLE} and ${IN_WINDOW}
    group by 1, 2 order by count(*) desc, 1 limit 1`);
  const [smallFilm] = await rows<{ slug: string }>(sql`
    select f.slug from screenings s join films f on f.id = s.film_id
    where s.starts_at >= ${NOW} and ${VISIBLE} and ${IN_WINDOW}
    group by 1 having count(*) between 20 and 40 order by 1 limit 1`);
  // The Films list (48 per page, Stage 9): how many pages it has now.
  const [{ films: filmsInWindow }] = await rows<{ films: number }>(sql`
    select count(distinct s.film_id)::int as films from screenings s
    where s.starts_at >= ${NOW} and ${VISIBLE} and ${IN_WINDOW}`);
  const filmsListPages = Math.max(1, Math.ceil(filmsInWindow / 48));
  const [busiestCinema] = await rows<{ slug: string }>(sql`
    select v.slug from screenings s join venues v on v.id = s.venue_id
    where (s.starts_at at time zone 'Europe/London')::date = ${tomorrow}::date and ${VISIBLE}
    group by 1 order by count(*) desc, 1 limit 1`);

  const pages = [
    { label: "whats-on today", path: "/" },
    { label: "whats-on tomorrow", path: `/?date=${tomorrow}` },
    { label: "films list", path: "/films" },
    { label: "cinemas list", path: "/cinemas" },
  ];
  if (filmsListPages >= 2)
    pages.push({ label: "films list page 2", path: "/films?page=2" });
  if (filmsListPages >= 3)
    pages.push({
      label: "films list last page",
      path: `/films?page=${filmsListPages}`,
    });
  if (busiestDay)
    pages.push({
      label: "whats-on busiest day",
      path: `/?date=${busiestDay.day}`,
    });
  if (busiestFilm) {
    pages.push({
      label: "film page (default)",
      path: `/films/${busiestFilm.slug}`,
    });
    pages.push({
      label: "film busiest film-day",
      path: `/films/${busiestFilm.slug}?date=${busiestFilm.day}`,
    });
  }
  if (smallFilm)
    pages.push({
      label: "film page (small)",
      path: `/films/${smallFilm.slug}`,
    });
  if (busiestCinema) {
    pages.push({
      label: "cinema busiest tomorrow",
      path: `/cinemas/${busiestCinema.slug}?date=${tomorrow}`,
    });
  }
  return pages;
}

async function fetchPage(
  base: string,
  path: string,
): Promise<{ html: string; ms: number; status: number }> {
  const started = performance.now();
  const response = await fetch(new URL(path, base));
  const html = await response.text();
  return { html, ms: performance.now() - started, status: response.status };
}

async function measurePage(
  base: string,
  label: string,
  path: string,
  runs: number,
): Promise<PageResult> {
  await fetchPage(base, path); // warm-up
  const timings: number[] = [];
  let last = { html: "", ms: 0, status: 0 };
  for (let i = 0; i < runs; i++) {
    last = await fetchPage(base, path);
    timings.push(last.ms);
  }
  timings.sort((a, b) => a - b);
  return {
    label,
    path,
    status: last.status,
    ms: timings[Math.floor(timings.length / 2)],
    ...measureHtml(last.html),
  };
}

async function measureJavaScript(base: string) {
  const { html } = await fetchPage(base, "/");
  const { gzipSync } = await import("node:zlib");
  let gzipBytes = 0;
  const srcs = extractScriptSrcs(html).filter((src) =>
    src.startsWith("/_next/"),
  );
  for (const src of srcs) {
    const text = await (await fetch(new URL(src, base))).text();
    gzipBytes += gzipSync(text, { level: 6 }).length;
  }
  return { files: srcs.length, gzipBytes };
}

function printReport(report: Report, previous?: Report) {
  const before = new Map(previous?.pages.map((p) => [p.label, p]));
  const pct = (now: number, then?: number) =>
    then
      ? ` (${now >= then ? "+" : ""}${Math.round((100 * (now - then)) / then)}%)`
      : "";
  console.log(`Measured ${report.base} at ${report.measuredAt}\n`);
  for (const p of report.pages) {
    const b = before.get(p.label);
    const t = TARGETS[p.label];
    const verdict = t
      ? p.htmlBytes <= t.html &&
        p.gzipBytes <= t.gzip &&
        p.elements <= t.elements
        ? "  ✓ target"
        : `  ✗ target (≤ ${formatBytes(t.html)}, ≤ ${formatBytes(t.gzip)} gzip, ≤ ${t.elements} elements)`
      : "";
    console.log(
      `${p.label.padEnd(24)} ${String(p.status)}  html ${formatBytes(p.htmlBytes).padStart(9)}${pct(p.htmlBytes, b?.htmlBytes)}` +
        `  gzip ${formatBytes(p.gzipBytes).padStart(7)}  react ${Math.round(p.reactDataShare * 100)}%` +
        `  elements ${String(p.elements).padStart(6)}${pct(p.elements, b?.elements)}` +
        `  ${Math.round(p.ms)} ms${p.ms > TIME_TARGET_MS ? " (slow)" : ""}${verdict}`,
    );
    console.log(`${"".padEnd(24)} ${p.path}`);
  }
  const js = report.javascript;
  console.log(
    `\nJavaScript on /: ${js.files} files, ${formatBytes(js.gzipBytes)} gzip${pct(js.gzipBytes, previous?.javascript.gzipBytes)}` +
      (js.gzipBytes <= JS_TARGET_GZIP
        ? "  ✓ target"
        : `  ✗ target (≤ ${formatBytes(JS_TARGET_GZIP)})`),
  );
}

/**
 * Crawls the site from its entry pages, following only content and paging
 * links, and checks that every bookable screening in the seven-day browsing
 * window has its booking link found somewhere.
 */
async function reachability(base: string) {
  const expected = new Set(
    (
      await rows<{ url: string }>(sql`
        select distinct s.booking_url as url from screenings s
        where s.booking_url is not null and not s.sold_out
          -- not starting during the crawl
          and s.starts_at >= ${NOW} + interval '1 hour' and ${VISIBLE}
          -- the browsing window: the UI offers nothing later
          and ${IN_WINDOW}`)
    ).map((r) => r.url),
  );

  const queue = ["/", "/films", "/cinemas"];
  const seen = new Set(queue);
  const found = new Set<string>();
  const failures: string[] = [];
  let pages = 0;
  const started = performance.now();
  const worker = async () => {
    for (let path = queue.shift(); path !== undefined; path = queue.shift()) {
      const response = await fetch(new URL(path, base));
      pages += 1;
      if (response.status !== 200) {
        failures.push(`${response.status} ${path}`);
        continue;
      }
      for (const href of extractHrefs(await response.text())) {
        if (expected.has(href)) found.add(href);
        const next = crawlablePath(href, base);
        if (next && !seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
  };
  // Workers re-check the queue until it stays empty.
  while (queue.length > 0) await Promise.all(Array.from({ length: 4 }, worker));

  const missing = [...expected].filter((u) => !found.has(u));
  console.log(
    `\nReachability: crawled ${pages} pages in ${Math.round((performance.now() - started) / 1000)} s; ` +
      `found ${found.size} of ${expected.size} booking links (${expected.size ? ((100 * found.size) / expected.size).toFixed(2) : "100.00"}%)` +
      (failures.length
        ? `; ${failures.length} non-200 pages, e.g. ${failures.slice(0, 3).join(", ")}`
        : ""),
  );
  if (missing.length)
    console.log(`  missing, e.g.: ${missing.slice(0, 5).join("  ")}`);
  return missing.length === 0 && failures.length === 0;
}

/**
 * Crawls only the Films list's own pages (`/films`, then its page links)
 * and checks that every film with a visible screening in the seven-day
 * window is linked from one of them (Stage 9: "every film is reachable
 * through the pages").
 */
async function filmsListReachability(base: string) {
  const expected = new Set(
    (
      await rows<{ slug: string }>(sql`
        select distinct f.slug from screenings s join films f on f.id = s.film_id
        -- not dropping out during the crawl
        where s.starts_at >= ${NOW} + interval '1 hour' and ${VISIBLE}
          and ${IN_WINDOW}`)
    ).map((r) => r.slug),
  );
  const queue = ["/films"];
  const seen = new Set(queue);
  const linked = new Set<string>();
  const failures: string[] = [];
  for (let path = queue.shift(); path !== undefined; path = queue.shift()) {
    const response = await fetch(new URL(path, base));
    if (response.status !== 200) {
      failures.push(`${response.status} ${path}`);
      continue;
    }
    for (const href of extractHrefs(await response.text())) {
      const film = href.match(/^\/films\/([a-z0-9-]+)$/);
      if (film) linked.add(film[1]);
      const next = crawlablePath(href, base, ["page"]);
      if (next?.startsWith("/films?page=") && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  const missing = [...expected].filter((slug) => !linked.has(slug));
  console.log(
    `Films list: ${seen.size} pages; ${expected.size - missing.length} of ${expected.size} films in the window linked ` +
      `(${expected.size ? ((100 * (expected.size - missing.length)) / expected.size).toFixed(2) : "100.00"}%)` +
      (failures.length ? `; non-200: ${failures.join(", ")}` : ""),
  );
  if (missing.length)
    console.log(`  missing, e.g.: ${missing.slice(0, 5).join("  ")}`);
  return missing.length === 0 && failures.length === 0;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const previous = args.compare
    ? (JSON.parse(await readFile(args.compare, "utf8")) as Report)
    : undefined;

  const pages: PageResult[] = [];
  for (const { label, path } of await pagesToMeasure()) {
    pages.push(await measurePage(args.base, label, path, args.runs));
  }
  const report: Report = {
    measuredAt: new Date().toISOString(),
    base: args.base,
    pages,
    javascript: await measureJavaScript(args.base),
  };
  printReport(report, previous);

  if (args.json) {
    await mkdir(dirname(args.json), { recursive: true });
    await writeFile(args.json, JSON.stringify(report, null, 2) + "\n");
    console.log(`\nSaved ${args.json}`);
  }
  if (args.reachability) {
    const screeningsOk = await reachability(args.base);
    const filmsOk = await filmsListReachability(args.base);
    if (!screeningsOk || !filmsOk) process.exitCode = 1;
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(closeDb);
