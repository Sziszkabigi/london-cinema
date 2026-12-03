import Link from "next/link";
import { pageNumbers, pagePosition } from "@/domain/whats-on-page";

/**
 * What's on's page links (Stage 7): "Showing 21–40 of 71 films", previous,
 * the page numbers and next. Plain links that keep the date and every
 * filter (`hrefForPage`, from `pageHref`), so they work without JavaScript
 * and are crawlable. Nothing is rendered when there's only one page.
 */
export function Pagination({
  page,
  pageCount,
  totalFilms,
  hrefForPage,
}: {
  page: number;
  pageCount: number;
  totalFilms: number;
  hrefForPage: (page: number) => string;
}) {
  if (pageCount <= 1) return null;
  const { first, last } = pagePosition(page, totalFilms);
  const box =
    "flex h-10 min-w-10 items-center justify-center rounded-md border px-3 text-sm transition-colors";
  const idle = `${box} border-line text-muted hover:border-foreground/30 hover:text-foreground`;

  return (
    <nav
      aria-label="Pages"
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <p className="text-sm text-muted">
        Showing {first}–{last} of {totalFilms} films
      </p>
      <ul className="flex flex-wrap items-center gap-2">
        {page > 1 && (
          <li>
            <Link href={hrefForPage(page - 1)} className={idle}>
              Previous<span className="sr-only"> page</span>
            </Link>
          </li>
        )}
        {pageNumbers(page, pageCount).map((n, i) =>
          n === "gap" ? (
            <li key={`gap-${i}`} aria-hidden className="px-1 text-muted">
              …
            </li>
          ) : (
            <li key={n}>
              <Link
                href={hrefForPage(n)}
                aria-current={n === page ? "page" : undefined}
                className={n === page ? `${box} border-gold text-gold` : idle}
              >
                <span className="sr-only">Page </span>
                {n}
              </Link>
            </li>
          ),
        )}
        {page < pageCount && (
          <li>
            <Link href={hrefForPage(page + 1)} className={idle}>
              Next<span className="sr-only"> page</span>
            </Link>
          </li>
        )}
      </ul>
    </nav>
  );
}
