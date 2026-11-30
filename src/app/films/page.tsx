import type { Metadata } from "next";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeading } from "@/components/ui/page-heading";

export const metadata: Metadata = { title: "Films" };

export default function FilmsPage() {
  return (
    <Container className="space-y-10 py-10 sm:py-14">
      <PageHeading
        title="Films"
        intro="Everything currently showing across London."
      />
      {/* The film list arrives in Step 3f. */}
      <EmptyState title="Films coming soon" />
    </Container>
  );
}
