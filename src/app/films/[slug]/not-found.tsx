import Link from "next/link";
import { Container } from "@/components/ui/container";

/** Shown (with a 404 status) when /films/[slug] calls notFound(). */
export default function FilmNotFound() {
  return (
    <Container className="py-20 text-center sm:py-28">
      <p className="text-sm font-medium tracking-[0.2em] text-gold uppercase">
        404
      </p>
      <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
        Film not found
      </h1>
      <p className="mx-auto mt-4 max-w-md text-muted">
        We couldn&apos;t find that film. It may no longer be showing, or the
        link may be wrong.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className="rounded-md bg-gold px-5 py-2.5 text-sm font-semibold text-background transition-opacity hover:opacity-90"
        >
          See what&apos;s on
        </Link>
        <Link
          href="/films"
          className="rounded-md border border-line px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:border-gold hover:text-gold"
        >
          Browse films
        </Link>
      </div>
    </Container>
  );
}
