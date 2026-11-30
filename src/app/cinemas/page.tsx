import type { Metadata } from "next";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeading } from "@/components/ui/page-heading";

export const metadata: Metadata = { title: "Cinemas" };

export default function CinemasPage() {
  return (
    <Container className="space-y-10 py-10 sm:py-14">
      <PageHeading
        title="Cinemas"
        intro="Chains and independents across London."
      />
      {/* The cinema list arrives in Step 3f. */}
      <EmptyState title="Cinemas coming soon" />
    </Container>
  );
}
