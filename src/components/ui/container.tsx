import type { ReactNode } from "react";

/**
 * Centres content with a maximum width and responsive side padding.
 * Used by the header, the footer and every page, so edges line up everywhere.
 */
export function Container({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 ${className}`}
    >
      {children}
    </div>
  );
}
