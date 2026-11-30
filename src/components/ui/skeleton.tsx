import type { ReactNode } from "react";

/**
 * A placeholder block shown while content loads. It pulses gently, but only
 * for people who haven't asked their device to reduce motion (motion-safe).
 */
export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`rounded-md bg-line/70 motion-safe:animate-pulse ${className}`}
    />
  );
}

/**
 * Wraps a skeleton layout: screen readers hear one short status message
 * ("Loading showtimes…") instead of a series of empty blocks.
 */
export function SkeletonRegion({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
