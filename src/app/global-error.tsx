"use client"; // Error boundaries must be Client Components.

import "./globals.css";

/**
 * Last-resort fallback, used only if the root layout itself fails. It
 * replaces the whole document, so it renders its own <html> and <body>
 * (and imports the global styles itself). Kept deliberately simple: no
 * header, fonts or data, just a way to recover.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="en-GB">
      <body className="flex min-h-dvh items-center justify-center px-4 text-center">
        <title>Something went wrong · London Cinema</title>
        <main className="max-w-md space-y-4">
          <h1 className="font-display text-4xl font-semibold">
            Something went wrong
          </h1>
          <p className="text-muted">
            London Cinema couldn&apos;t load. Please try again in a moment.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="rounded-md bg-gold px-5 py-2.5 text-sm font-semibold text-background"
          >
            Try again
          </button>
          {error.digest && (
            <p className="text-xs text-muted">Reference: {error.digest}</p>
          )}
        </main>
      </body>
    </html>
  );
}
