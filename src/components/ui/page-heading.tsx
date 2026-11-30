import type { ReactNode } from "react";

/** The page's main heading (the only <h1>), with an optional short intro. */
export function PageHeading({
  title,
  intro,
}: {
  title: string;
  intro?: ReactNode;
}) {
  return (
    <header className="space-y-3">
      <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
        {title}
      </h1>
      {intro && (
        <p className="max-w-2xl text-base text-muted sm:text-lg">{intro}</p>
      )}
    </header>
  );
}
