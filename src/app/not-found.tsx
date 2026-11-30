import Link from "next/link";
import { Container } from "@/components/ui/container";

export default function NotFound() {
  return (
    <Container className="py-20 text-center sm:py-28">
      <p className="text-sm font-medium tracking-[0.2em] text-gold uppercase">
        404
      </p>
      <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
        This reel is missing
      </h1>
      <p className="mx-auto mt-4 max-w-md text-muted">
        We couldn&apos;t find the page you were looking for.
      </p>
      <Link
        href="/"
        className="mt-8 inline-block rounded-md bg-gold px-5 py-2.5 text-sm font-semibold text-background transition-opacity hover:opacity-90"
      >
        See what&apos;s on
      </Link>
    </Container>
  );
}
