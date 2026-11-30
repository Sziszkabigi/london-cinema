import type { Metadata } from "next";
import { connection } from "next/server";
import { VenueCard } from "@/components/cinemas/venue-card";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeading } from "@/components/ui/page-heading";
import { groupVenuesByArea } from "@/domain/venues";
import { listVenues } from "@/queries/cinemas";

export const metadata: Metadata = { title: "Cinemas" };

/** All cinemas, grouped by area. */
export default async function CinemasPage() {
  // Render per request. This page reads nothing from the request, so without
  // this Next.js would prerender it, querying the database during `next build`
  // (where there may be no database). Caching is decided at deployment.
  await connection();
  const groups = groupVenuesByArea(await listVenues());
  const total = groups.reduce((n, g) => n + g.venues.length, 0);

  return (
    <Container className="space-y-10 py-10 sm:py-14">
      <PageHeading
        title="Cinemas"
        intro={`${total} ${total === 1 ? "cinema" : "cinemas"} across London, from the big chains to the independents.`}
      />

      {groups.length === 0 ? (
        <EmptyState title="No cinemas listed yet" />
      ) : (
        groups.map((group) => {
          const headingId = `area-${group.area ?? "other"}`;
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
        })
      )}
    </Container>
  );
}
