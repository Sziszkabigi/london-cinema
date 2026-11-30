import Link from "next/link";
import { Container } from "@/components/ui/container";
import { NavLink } from "./nav-link";

const NAV_ITEMS = [
  { href: "/", label: "What's on" },
  { href: "/films", label: "Films" },
  { href: "/cinemas", label: "Cinemas" },
];

export function SiteHeader() {
  return (
    <header className="border-b border-line">
      {/* Mobile: brand above the navigation. From the sm breakpoint: one row. */}
      <Container className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:py-5">
        <Link href="/" className="w-fit font-display text-2xl tracking-tight">
          London <span className="text-gold italic">Cinema</span>
        </Link>

        <nav aria-label="Main">
          <ul className="flex gap-6 sm:gap-8">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <NavLink {...item} />
              </li>
            ))}
          </ul>
        </nav>
      </Container>
    </header>
  );
}
