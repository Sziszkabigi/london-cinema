"use client";

// A Client Component only because it needs the current URL (usePathname) to
// highlight the active page. Kept tiny so very little JavaScript ships.
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, label }: { href: string; label: string }) {
  const pathname = usePathname();
  // "/" (What's on) must match exactly; sections also match their sub-pages,
  // e.g. /films/alien-1979 highlights "Films".
  const isActive =
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      aria-current={isActive ? "page" : undefined}
      className={`relative py-2 text-sm font-medium tracking-wide transition-colors ${
        isActive ? "text-gold" : "text-muted hover:text-foreground"
      }`}
    >
      {label}
      {/* Thin gold underline marks the active page. */}
      {isActive && (
        <span
          aria-hidden
          className="absolute inset-x-0 -bottom-px h-px bg-gold"
        />
      )}
    </Link>
  );
}
