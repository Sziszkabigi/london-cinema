import Link from "next/link";
import { Container } from "@/components/ui/container";

/** Shown (with a 404 status) when /cinemas/[slug] calls notFound(). */
export default function CinemaNotFound() {
  return (
    <Container className="py-20 text-center sm:py-28">
      <p className="text-sm font-medium tracking-[0.2em] text-gold uppercase">
        404
      </p>
      <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
        Cinema not found
      </h1>
      <p className="mx-auto mt-4 max-w-md text-muted">
        We couldn&apos;t find that cinema. The link may be wrong, or the cinema
        may no longer be listed.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          href="/cinemas"
          className="rounded-md bg-gold px-5 py-2.5 text-sm font-semibold text-background transition-opacity hover:opacity-90"
        >
          Browse cinemas
        </Link>
        <Link
          href="/"
          className="rounded-md border border-line px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:border-gold hover:text-gold"
        >
          See what&apos;s on
        </Link>
      </div>
    </Container>
  );
}
