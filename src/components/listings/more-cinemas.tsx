"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ListingFilters } from "@/domain/listing-filters";
import { cinemaPageHref } from "@/domain/listing-links";
import type { Showtime, VenueSummary } from "@/domain/listings";
import { VenueShowtimes } from "./venue-showtimes";

type LoadedCinema = { venue: VenueSummary; showtimes: Showtime[] };

/** Nothing to subscribe to: being in the browser doesn't change. */
const noSubscription = () => () => {};

/**
 * "Show all cinemas (N more)" on a What's on film card (Stage 7). Shown
 * only when matching cinemas are hidden.
 *
 * - Without JavaScript (and before hydration): a link to the film's page
 *   for the same date and filters, which lists every cinema.
 * - With JavaScript: a button that loads the hidden cinemas in place from
 *   the read-only route (same order, date and filters), renders them with
 *   the same component as the others, moves focus to the first one, and
 *   announces how many were added. Nothing hidden is in the page until
 *   asked for.
 */
export function MoreCinemas({
  hiddenCount,
  apiHref,
  filmHref,
  filmTitle,
  filters,
  today,
}: {
  hiddenCount: number;
  /** The route for this film's hidden cinemas (`hiddenCinemasHref`). */
  apiHref: string;
  /** The film's page with the same date and filters (`filmHref`). */
  filmHref: string;
  filmTitle: string;
  filters: ListingFilters;
  today: string;
}) {
  // False in the server render and during hydration (so both render the
  // link), true once React runs in the browser.
  const enhanced = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [loaded, setLoaded] = useState<LoadedCinema[] | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // After loading: focus the first newly loaded cinema's link.
  useEffect(() => {
    if (loaded?.length) listRef.current?.querySelector("a")?.focus();
  }, [loaded]);

  async function load() {
    setState("loading");
    try {
      const response = await fetch(apiHref, {
        headers: { accept: "application/json" },
      });
      if (!response.ok) throw new Error(String(response.status));
      const body = (await response.json()) as {
        cinemas: {
          venue: VenueSummary;
          showtimes: (Omit<Showtime, "startsAt"> & { startsAt: string })[];
        }[];
      };
      setLoaded(
        body.cinemas.map(({ venue, showtimes }) => ({
          venue,
          showtimes: showtimes.map((s) => ({
            ...s,
            startsAt: new Date(s.startsAt),
          })),
        })),
      );
      setState("idle");
    } catch {
      setState("error");
    }
  }

  const label = `Show all cinemas (${hiddenCount} more)`;
  const buttonClass =
    "text-sm text-muted underline decoration-line underline-offset-4 transition-colors hover:text-gold";

  return (
    <>
      {loaded && (
        <div
          ref={listRef}
          className="divide-y divide-line border-t border-line"
        >
          {loaded.map(({ venue, showtimes }) => (
            <VenueShowtimes
              key={venue.slug}
              venue={venue}
              showtimes={showtimes}
              filmTitle={filmTitle}
              cinemaHref={cinemaPageHref(venue.slug, filters, today)}
            />
          ))}
        </div>
      )}
      <p aria-live="polite" className="sr-only">
        {loaded
          ? `${loaded.length} more ${loaded.length === 1 ? "cinema" : "cinemas"} added`
          : ""}
      </p>
      {!loaded && (
        <div className="border-t border-line pt-3">
          {enhanced ? (
            <button
              type="button"
              onClick={load}
              disabled={state === "loading"}
              aria-busy={state === "loading"}
              className={buttonClass}
            >
              {state === "loading" ? "Loading cinemas…" : label}
            </button>
          ) : (
            <Link href={filmHref} className={buttonClass}>
              {label}
            </Link>
          )}
          {state === "error" && (
            <p role="alert" className="mt-2 text-sm text-muted">
              Couldn&apos;t load the other cinemas.{" "}
              <Link
                href={filmHref}
                className="underline underline-offset-4 hover:text-gold"
              >
                See them on the film&apos;s page
              </Link>
              .
            </p>
          )}
        </div>
      )}
    </>
  );
}
