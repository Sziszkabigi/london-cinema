import { Container } from "@/components/ui/container";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line">
      <Container className="space-y-2 py-8 text-xs leading-relaxed text-muted">
        <p>
          Listings are for guidance only. Always check with the cinema before
          you go.
        </p>
        {/* Required by the CC BY 4.0 licence (docs/decisions/0001). */}
        <p>
          Screening data from{" "}
          <a
            href="https://clusterflick.com"
            className="underline decoration-line underline-offset-4 hover:text-foreground"
          >
            Clusterflick
          </a>{" "}
          (
          <a
            href="https://creativecommons.org/licenses/by/4.0/"
            className="underline decoration-line underline-offset-4 hover:text-foreground"
          >
            CC BY 4.0
          </a>
          ), transformed and filtered by London Cinema.
        </p>
      </Container>
    </footer>
  );
}
