import type { ReactNode } from "react";

/** A calm panel for "nothing to show" situations. */
export function EmptyState({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-line bg-surface px-6 py-12 text-center sm:px-10">
      <p className="font-display text-xl">{title}</p>
      {children && (
        <div className="mx-auto mt-3 max-w-md text-sm text-muted">
          {children}
        </div>
      )}
    </div>
  );
}
