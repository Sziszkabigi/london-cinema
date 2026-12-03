import { type NextRequest, NextResponse } from "next/server";
import { browsingWindow } from "@/domain/date-range";
import {
  parseListingFilters,
  reconcileSelections,
} from "@/domain/listing-filters";
import { londonDateOf } from "@/domain/london-time";
import { isSlug } from "@/domain/slug";
import type { RawSearchParams } from "@/domain/whats-on-filters";
import { getHiddenCinemas, getVenueRegions } from "@/queries/whats-on";

/**
 * GET /api/whats-on/cinemas?film=<slug>&<What's on filters>
 *
 * The cinemas a What's on film card doesn't show at first ("Show all
 * cinemas", Stage 7): every matching cinema after the first six, in the same
 * order, for the same date and filters (built by `hiddenCinemasHref`).
 * Read-only. Untrusted parameters are parsed like the page's (invalid
 * values dropped, the seven-day window enforced); an invalid film slug is a
 * 400. Reading the request makes this run on every request.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const film = params.get("film") ?? "";
  if (!isSlug(film)) {
    return NextResponse.json({ error: "Invalid film" }, { status: 400 });
  }

  const raw: RawSearchParams = {};
  for (const key of new Set(params.keys())) raw[key] = params.getAll(key);

  const now = new Date();
  const today = londonDateOf(now);
  const { filters } = reconcileSelections(
    parseListingFilters(raw, today, browsingWindow(today)),
    await getVenueRegions(),
  );
  const cinemas = await getHiddenCinemas(filters, film, now);

  return NextResponse.json(
    { cinemas },
    {
      headers: {
        // Listings change with every import and with the time of day.
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex",
      },
    },
  );
}
