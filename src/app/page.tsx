import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeading } from "@/components/ui/page-heading";

export default function WhatsOnPage() {
  return (
    <Container className="space-y-10 py-10 sm:py-14">
      <PageHeading
        title="What's on in London"
        intro="Showtimes across London's cinemas, from the big chains to the independents."
      />
      {/* Search, date selector, filters and listings arrive in Steps 3c and 3d. */}
      <EmptyState title="Listings coming soon">
        Search, dates, filters and showtimes will appear here.
      </EmptyState>
    </Container>
  );
}
