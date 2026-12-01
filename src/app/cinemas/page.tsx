import type { Metadata } from "next";
import { connection } from "next/server";
import { VenueCard } from "@/components/cinemas/venue-card";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeading } from "@/components/ui/page-heading";
import { groupVenuesByRegion } from "@/domain/venues";
import { listVenues } from "@/queries/cinemas";

export const metadata: Metadata = {
  title: "Cinemas",
  description:
    "London's cinemas by area, from the big chains to the independents, with addresses and showtimes.",
};

/** All cinemas, grouped by region, rendered completely (works without JavaScript). */
export default async function CinemasPage() {
  // Render per request. This page reads nothing from the request, so without
  // this Next.js would prerender it, querying the database during `next build`
  // (where there may be no database). Caching is decided at deployment.
  await connection();

  return (
    <Container className="space-y-10 py-10 sm:py-14">
      <PageHeading
        title="Cinemas"
        intro="Chains and independents across London."
      />
      <CinemasByRegion />
    </Container>
  );
}

async function CinemasByRegion() {
  const groups = groupVenuesByRegion(await listVenues());
  if (groups.length === 0) return <EmptyState title="No cinemas listed yet" />;

  return (
    <div className="space-y-10">
      {groups.map((group) => {
        const headingId = `region-${group.region ?? "other"}`;
        return (
          <section
            key={group.label}
            aria-labelledby={headingId}
            className="space-y-4"
          >
            <div className="flex items-baseline justify-between gap-4 border-b border-line pb-3">
              <h2 id={headingId} className="font-display text-2xl">
                {group.label}
              </h2>
              <p className="text-sm text-muted">
                {group.venues.length}{" "}
                {group.venues.length === 1 ? "cinema" : "cinemas"}
              </p>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {group.venues.map((venue) => (
                <li key={venue.slug}>
                  <VenueCard venue={venue} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
