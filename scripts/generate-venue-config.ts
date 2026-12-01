/**
 * Drafts src/config/venues.ts from Clusterflick's venue index (ADR 0003).
 *
 *   pnpm exec tsx scripts/generate-venue-config.ts --dry-run   # print only
 *   pnpm exec tsx scripts/generate-venue-config.ts             # write the file
 *
 * One-off tool: the generated file is reviewed, committed and then maintained
 * by hand. Re-running it overwrites manual edits, so check the diff.
 *
 * It verifies coverage rather than assuming it: every venue's postcode is
 * looked up on postcodes.io (free, open ONS data) and must be in the region
 * "London". Terminated postcodes fall back to the venue's coordinates.
 */
import { writeFileSync } from "node:fs";
import { z } from "zod";
import { regionForPostcode, type RegionId } from "@/domain/regions";
import type { ChainId } from "@/domain/venues";
import type { VenueConfig } from "@/config/venue-config";

const INDEX_URL = "https://clusterflick.com/datasets/index.json";
const POSTCODES_API = "https://api.postcodes.io";
const OUTPUT = "src/config/venues.ts";
const HEADERS = { "User-Agent": "LondonCinema/0.1" };

const CHAINS: { prefix: string; chain: ChainId; slugPrefix: string }[] = [
  { prefix: "cineworld.co.uk-", chain: "cineworld", slugPrefix: "cineworld-" },
  { prefix: "odeon.co.uk-", chain: "odeon", slugPrefix: "odeon-" },
  { prefix: "myvue.com-", chain: "vue", slugPrefix: "vue-" },
  {
    prefix: "picturehouses.com-",
    chain: "picturehouse",
    slugPrefix: "picturehouse-",
  },
  { prefix: "everymancinema.com-", chain: "everyman", slugPrefix: "everyman-" },
];

/** Independents included by name, with hand-picked slug, name and neighbourhood. */
const INDEPENDENTS: Record<
  string,
  { slug: string; name: string; neighbourhood: string }
> = {
  "bfi.org.uk-imax": {
    slug: "bfi-imax",
    name: "BFI IMAX",
    neighbourhood: "Waterloo",
  },
  "bfi.org.uk-southbank": {
    slug: "bfi-southbank",
    name: "BFI Southbank",
    neighbourhood: "South Bank",
  },
  "princecharlescinema.com": {
    slug: "prince-charles-cinema",
    name: "The Prince Charles Cinema",
    neighbourhood: "Leicester Square",
  },
};

/**
 * Neighbourhood corrections where the venue name doesn't say where it is
 * (filled in after reviewing a dry run).
 */
const NEIGHBOURHOOD_OVERRIDES: Record<string, string | null> = {
  "cineworld.co.uk-the-o2-greenwich": "Greenwich Peninsula",
  "everymancinema.com-borough-yards": "London Bridge",
  "everymancinema.com-broadgate": "Liverpool Street",
  "everymancinema.com-everyman-on-the-canal-at-kings-cross": "King's Cross",
  "everymancinema.com-screen-on-the-green": "Islington",
  "everymancinema.com-stratford-international": "Stratford",
  "everymancinema.com-the-whiteley": "Bayswater",
  "myvue.com-croydon-purley-way": "Croydon",
  "myvue.com-leicester-square": "Leicester Square",
  "myvue.com-westfield": "Shepherd's Bush",
  "myvue.com-westfield-stratford-city": "Stratford",
  "odeon.co.uk-islington": "Islington",
  "odeon.co.uk-lee-valley": "Edmonton",
  "odeon.co.uk-west-end": "Leicester Square",
  "picturehouses.com-central": "Piccadilly Circus",
  "picturehouses.com-the-gate": "Notting Hill",
  "picturehouses.com-the-ritzy": "Brixton",
};

/** Slug corrections where the source id would give an awkward URL. */
const SLUG_OVERRIDES: Record<string, string> = {
  "everymancinema.com-everyman-on-the-canal-at-kings-cross":
    "everyman-on-the-canal",
};

const indexSchema = z.object({
  licence: z.string(),
  venues: z.record(
    z.string(),
    z.object({
      name: z.string(),
      type: z.string(),
      address: z.string(),
      geo: z.object({ lat: z.number(), lon: z.number() }).nullable().optional(),
    }),
  ),
});

const POSTCODE_AT_END = /([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})(?:,\s*UK)?\s*$/i;

/**
 * "ODEON Luxe Leicester Square" → "Leicester Square",
 * "Clapham Picturehouse" → "Clapham" (brand removed at either end).
 */
function neighbourhoodFromName(name: string): string | null {
  const rest = name
    .replace(
      /^(cineworld|odeon luxe & dine|odeon luxe|odeon|vue|picturehouse|everyman)\s+/i,
      "",
    )
    .replace(/\s+(library\s+&\s+)?picturehouse(\s+&\s+cafe)?$/i, "")
    .trim();
  return rest && rest !== name ? rest : null;
}

/** Consistent brand casing, e.g. "Odeon Greenwich" → "ODEON Greenwich". */
function normaliseName(name: string): string {
  return name.replace(/^odeon\b/i, "ODEON");
}

type PostcodeInfo = {
  region: string;
  borough: string;
  via: "postcode" | "coordinates";
};

async function lookUpPostcodes(
  venues: {
    id: string;
    postcode: string;
    geo?: { lat: number; lon: number } | null;
  }[],
): Promise<Map<string, PostcodeInfo>> {
  const response = await fetch(`${POSTCODES_API}/postcodes`, {
    method: "POST",
    headers: { ...HEADERS, "Content-Type": "application/json" },
    body: JSON.stringify({ postcodes: venues.map((v) => v.postcode) }),
  });
  if (!response.ok) throw new Error(`postcodes.io: HTTP ${response.status}`);
  const body = (await response.json()) as {
    result: {
      query: string;
      result: { region: string; admin_district: string } | null;
    }[];
  };
  const byPostcode = new Map(body.result.map((r) => [r.query, r.result]));

  const info = new Map<string, PostcodeInfo>();
  for (const venue of venues) {
    const hit = byPostcode.get(venue.postcode);
    if (hit) {
      info.set(venue.id, {
        region: hit.region,
        borough: hit.admin_district,
        via: "postcode",
      });
      continue;
    }
    // Terminated or unknown postcode: use the venue's coordinates instead.
    if (!venue.geo) continue;
    const near = await fetch(
      `${POSTCODES_API}/postcodes?lon=${venue.geo.lon}&lat=${venue.geo.lat}&limit=1`,
      { headers: HEADERS },
    );
    const nearest = (
      (await near.json()) as {
        result: { region: string; admin_district: string }[] | null;
      }
    ).result?.[0];
    if (nearest) {
      info.set(venue.id, {
        region: nearest.region,
        borough: nearest.admin_district,
        via: "coordinates",
      });
    }
  }
  return info;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");

  const index = indexSchema.parse(
    await (await fetch(INDEX_URL, { headers: HEADERS })).json(),
  );
  if (index.licence !== "CC BY 4.0") {
    throw new Error(
      `Unexpected licence "${index.licence}": stopping (ADR 0003).`,
    );
  }

  const selected = Object.entries(index.venues).filter(
    ([id]) => CHAINS.some((c) => id.startsWith(c.prefix)) || id in INDEPENDENTS,
  );
  const withPostcodes = selected.map(([id, venue]) => {
    const postcode = POSTCODE_AT_END.exec(venue.address)?.[1]?.toUpperCase();
    if (!postcode)
      throw new Error(`No postcode in address of ${id}: ${venue.address}`);
    return { id, venue, postcode, geo: venue.geo };
  });

  const postcodeInfo = await lookUpPostcodes(withPostcodes);

  const problems: string[] = [];
  const configs: (VenueConfig & {
    borough: string;
    postcode: string;
    via: string;
  })[] = [];
  for (const { id, venue, postcode } of withPostcodes) {
    const info = postcodeInfo.get(id);
    if (!info) {
      problems.push(`${id}: postcode ${postcode} not found and no coordinates`);
      continue;
    }
    if (info.region !== "London") {
      problems.push(
        `${id}: outside Greater London (${info.region}, ${info.borough})`,
      );
      continue;
    }
    const region: RegionId | null = regionForPostcode(postcode);
    if (!region) {
      problems.push(`${id}: no region rule for postcode ${postcode}`);
      continue;
    }

    const chain = CHAINS.find((c) => id.startsWith(c.prefix));
    const independent = INDEPENDENTS[id];
    configs.push({
      slug:
        SLUG_OVERRIDES[id] ??
        (chain
          ? chain.slugPrefix + id.slice(chain.prefix.length)
          : independent.slug),
      name: independent?.name ?? normaliseName(venue.name),
      chain: chain?.chain ?? null,
      region,
      neighbourhood:
        id in NEIGHBOURHOOD_OVERRIDES
          ? NEIGHBOURHOOD_OVERRIDES[id]
          : (independent?.neighbourhood ?? neighbourhoodFromName(venue.name)),
      sources: { clusterflick: id },
      listingsSource: "clusterflick",
      borough: info.borough,
      postcode,
      via: info.via,
    });
  }
  configs.sort((a, b) => a.slug.localeCompare(b.slug));

  // Report
  for (const c of configs) {
    console.log(
      `${c.slug.padEnd(36)} ${c.region.padEnd(11)} ${String(c.neighbourhood).padEnd(26)} ${c.postcode.padEnd(9)} ${c.borough}${c.via === "coordinates" ? " (via coordinates: postcode terminated)" : ""}`,
    );
  }
  const counts = configs.reduce<Record<string, number>>((acc, c) => {
    const key = c.chain ?? "independent";
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
  console.log(`\n${configs.length} venues`, counts);
  console.log(`${new Set(configs.map((c) => c.borough)).size} London boroughs`);
  if (problems.length > 0) {
    console.error("\nProblems (not written):\n  " + problems.join("\n  "));
    process.exitCode = 1;
    return;
  }
  if (dryRun) {
    console.log("\nDry run: nothing written.");
    return;
  }

  const entries = configs.map(
    ({
      slug,
      name,
      chain,
      region,
      neighbourhood,
      sources,
      listingsSource,
      borough,
    }) =>
      `  // ${borough}\n  ${JSON.stringify({ slug, name, chain, region, neighbourhood, sources, listingsSource })},`,
  );
  writeFileSync(
    OUTPUT,
    `/**
 * The curated list of venues we ingest (ADR 0003).
 *
 * Drafted by scripts/generate-venue-config.ts from Clusterflick's index on
 * ${new Date().toISOString().slice(0, 10)}, with every venue verified to be in
 * Greater London via postcodes.io. Maintained by hand from here on.
 *
 * Slugs become URLs: never change a slug once it's live.
 */
import type { VenueConfig } from "./venue-config";

export const VENUES: VenueConfig[] = [
${entries.join("\n")}
];
`,
  );
  console.log(`\nWrote ${OUTPUT}. Run Prettier, then review the diff.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
