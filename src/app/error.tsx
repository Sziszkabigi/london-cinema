"use client"; // Error boundaries must be Client Components.

import Link from "next/link";
import { useEffect } from "react";
import { Container } from "@/components/ui/container";

/**
 * Shown when a page fails to render, e.g. if the database is unreachable.
 * The site header and footer stay in place (this replaces the page only).
 *
 * - "Try again" calls retry(), which re-fetches the data and re-renders, so a
 *   temporary problem can recover without a full reload.
 * - The real error message is never shown: Next.js hides server error details
 *   from the browser on purpose. The short reference (`digest`) matches the
 *   entry in the server logs.
 */
export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    // Visible in the browser console during development.
    console.error(error);
  }, [error]);

  return (
    <Container className="py-20 text-center sm:py-28">
      <p className="text-sm font-medium tracking-[0.2em] text-gold uppercase">
        Intermission
      </p>
      <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
        Something went wrong
      </h1>
      <p className="mx-auto mt-4 max-w-md text-muted">
        We couldn&apos;t load this page just now. Please try again in a moment.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="rounded-md bg-gold px-5 py-2.5 text-sm font-semibold text-background transition-opacity hover:opacity-90"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-md border border-line px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:border-gold hover:text-gold"
        >
          See what&apos;s on
        </Link>
      </div>
      {error.digest && (
        <p className="mt-8 text-xs text-muted">Reference: {error.digest}</p>
      )}
    </Container>
  );
}
