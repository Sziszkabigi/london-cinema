import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";

/**
 * Placeholder for a list of film listing cards, shaped like the real cards
 * (same grid, poster, title, showtime rows), so the page doesn't jump when
 * the data arrives.
 */
export function ListingsSkeleton({
  cards = 3,
  label = "Loading showtimes…",
  withVenues = true,
}: {
  cards?: number;
  label?: string;
  /** Show cinema-name columns (What's on, film page) or only times (cinema page). */
  withVenues?: boolean;
}) {
  return (
    <SkeletonRegion label={label}>
      <div className="space-y-4">
        <div className="flex items-baseline justify-between">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="hidden h-4 w-32 sm:block" />
        </div>
        {Array.from({ length: cards }, (_, i) => (
          <div
            key={i}
            className="grid grid-cols-[3.5rem_1fr] gap-x-4 rounded-lg border border-line bg-surface p-4 sm:grid-cols-[6rem_1fr] sm:gap-x-6 sm:p-6 lg:grid-cols-[7rem_1fr]"
          >
            <Skeleton className="aspect-[2/3] w-full sm:row-span-2" />
            <div className="space-y-2 self-center sm:self-start">
              <Skeleton className="h-6 w-2/3 max-w-xs" />
              <Skeleton className="h-4 w-40" />
            </div>
            <div className="col-span-2 mt-4 space-y-4 sm:col-span-1 sm:col-start-2">
              {Array.from({ length: withVenues ? 2 : 1 }, (_, row) => (
                <div
                  key={row}
                  className="grid gap-3 md:grid-cols-[13rem_1fr] md:gap-6"
                >
                  {withVenues && <Skeleton className="h-5 w-40" />}
                  <div className="flex gap-2">
                    <Skeleton className="h-14 w-20" />
                    <Skeleton className="h-14 w-20" />
                    <Skeleton className="hidden h-14 w-20 sm:block" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}
