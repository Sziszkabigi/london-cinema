/**
 * The curated list of venues we ingest (ADR 0003).
 *
 * Drafted by scripts/generate-venue-config.ts from Clusterflick's index on
 * 2026-12-01, with every venue verified to be in
 * Greater London via postcodes.io. Maintained by hand from here on.
 *
 * Slugs become URLs: never change a slug once it's live.
 */
import type { VenueConfig } from "./venue-config";

export const VENUES: VenueConfig[] = [
  // Lambeth
  {
    slug: "bfi-imax",
    name: "BFI IMAX",
    chain: null,
    region: "central",
    neighbourhood: "Waterloo",
    sources: { clusterflick: "bfi.org.uk-imax" },
    listingsSource: "clusterflick",
  },
  // Lambeth
  {
    slug: "bfi-southbank",
    name: "BFI Southbank",
    chain: null,
    region: "central",
    neighbourhood: "South Bank",
    sources: { clusterflick: "bfi.org.uk-southbank" },
    listingsSource: "clusterflick",
  },
  // Bexley
  {
    slug: "cineworld-bexleyheath",
    name: "Cineworld Bexleyheath",
    chain: "cineworld",
    region: "south-east",
    neighbourhood: "Bexleyheath",
    sources: { clusterflick: "cineworld.co.uk-bexleyheath" },
    listingsSource: "clusterflick",
  },
  // Enfield
  {
    slug: "cineworld-enfield",
    name: "Cineworld Enfield",
    chain: "cineworld",
    region: "north",
    neighbourhood: "Enfield",
    sources: { clusterflick: "cineworld.co.uk-enfield" },
    listingsSource: "clusterflick",
  },
  // Hounslow
  {
    slug: "cineworld-feltham",
    name: "Cineworld Feltham",
    chain: "cineworld",
    region: "west",
    neighbourhood: "Feltham",
    sources: { clusterflick: "cineworld.co.uk-feltham" },
    listingsSource: "clusterflick",
  },
  // Hounslow
  {
    slug: "cineworld-hounslow",
    name: "Cineworld Hounslow",
    chain: "cineworld",
    region: "west",
    neighbourhood: "Hounslow",
    sources: { clusterflick: "cineworld.co.uk-hounslow" },
    listingsSource: "clusterflick",
  },
  // Redbridge
  {
    slug: "cineworld-ilford",
    name: "Cineworld Ilford",
    chain: "cineworld",
    region: "east",
    neighbourhood: "Ilford",
    sources: { clusterflick: "cineworld.co.uk-ilford" },
    listingsSource: "clusterflick",
  },
  // Westminster
  {
    slug: "cineworld-leicester-square",
    name: "Cineworld Leicester Square",
    chain: "cineworld",
    region: "central",
    neighbourhood: "Leicester Square",
    sources: { clusterflick: "cineworld.co.uk-leicester-square" },
    listingsSource: "clusterflick",
  },
  // Hillingdon
  {
    slug: "cineworld-south-ruislip",
    name: "Cineworld South Ruislip",
    chain: "cineworld",
    region: "north-west",
    neighbourhood: "South Ruislip",
    sources: { clusterflick: "cineworld.co.uk-south-ruislip" },
    listingsSource: "clusterflick",
  },
  // Greenwich
  {
    slug: "cineworld-the-o2-greenwich",
    name: "Cineworld The O2 Greenwich",
    chain: "cineworld",
    region: "south-east",
    neighbourhood: "Greenwich Peninsula",
    sources: { clusterflick: "cineworld.co.uk-the-o2-greenwich" },
    listingsSource: "clusterflick",
  },
  // Wandsworth
  {
    slug: "cineworld-wandsworth",
    name: "Cineworld Wandsworth",
    chain: "cineworld",
    region: "south-west",
    neighbourhood: "Wandsworth",
    sources: { clusterflick: "cineworld.co.uk-wandsworth" },
    listingsSource: "clusterflick",
  },
  // Brent
  {
    slug: "cineworld-wembley",
    name: "Cineworld Wembley",
    chain: "cineworld",
    region: "north-west",
    neighbourhood: "Wembley",
    sources: { clusterflick: "cineworld.co.uk-wembley" },
    listingsSource: "clusterflick",
  },
  // Tower Hamlets
  {
    slug: "cineworld-west-india-quay",
    name: "Cineworld West India Quay",
    chain: "cineworld",
    region: "east",
    neighbourhood: "West India Quay",
    sources: { clusterflick: "cineworld.co.uk-west-india-quay" },
    listingsSource: "clusterflick",
  },
  // Haringey
  {
    slug: "cineworld-wood-green",
    name: "Cineworld Wood Green",
    chain: "cineworld",
    region: "north",
    neighbourhood: "Wood Green",
    sources: { clusterflick: "cineworld.co.uk-wood-green" },
    listingsSource: "clusterflick",
  },
  // Westminster
  {
    slug: "everyman-baker-street",
    name: "Everyman Baker Street",
    chain: "everyman",
    region: "central",
    neighbourhood: "Baker Street",
    sources: { clusterflick: "everymancinema.com-baker-street" },
    listingsSource: "clusterflick",
  },
  // Barnet
  {
    slug: "everyman-barnet",
    name: "Everyman Barnet",
    chain: "everyman",
    region: "north",
    neighbourhood: "Barnet",
    sources: { clusterflick: "everymancinema.com-barnet" },
    listingsSource: "clusterflick",
  },
  // Camden
  {
    slug: "everyman-belsize-park",
    name: "Everyman Belsize Park",
    chain: "everyman",
    region: "north-west",
    neighbourhood: "Belsize Park",
    sources: { clusterflick: "everymancinema.com-belsize-park" },
    listingsSource: "clusterflick",
  },
  // Southwark
  {
    slug: "everyman-borough-yards",
    name: "Everyman Borough Yards",
    chain: "everyman",
    region: "central",
    neighbourhood: "London Bridge",
    sources: { clusterflick: "everymancinema.com-borough-yards" },
    listingsSource: "clusterflick",
  },
  // Hounslow
  {
    slug: "everyman-brentford",
    name: "Everyman Brentford",
    chain: "everyman",
    region: "west",
    neighbourhood: "Brentford",
    sources: { clusterflick: "everymancinema.com-brentford" },
    listingsSource: "clusterflick",
  },
  // City of London
  {
    slug: "everyman-broadgate",
    name: "Everyman Broadgate",
    chain: "everyman",
    region: "central",
    neighbourhood: "Liverpool Street",
    sources: { clusterflick: "everymancinema.com-broadgate" },
    listingsSource: "clusterflick",
  },
  // Tower Hamlets
  {
    slug: "everyman-canary-wharf",
    name: "Everyman Canary Wharf",
    chain: "everyman",
    region: "east",
    neighbourhood: "Canary Wharf",
    sources: { clusterflick: "everymancinema.com-canary-wharf" },
    listingsSource: "clusterflick",
  },
  // Kensington and Chelsea
  {
    slug: "everyman-chelsea",
    name: "Everyman Chelsea",
    chain: "everyman",
    region: "south-west",
    neighbourhood: "Chelsea",
    sources: { clusterflick: "everymancinema.com-chelsea" },
    listingsSource: "clusterflick",
  },
  // Bromley
  {
    slug: "everyman-crystal-palace",
    name: "Everyman Crystal Palace",
    chain: "everyman",
    region: "south-east",
    neighbourhood: "Crystal Palace",
    sources: { clusterflick: "everymancinema.com-crystal-palace" },
    listingsSource: "clusterflick",
  },
  // Camden
  {
    slug: "everyman-hampstead",
    name: "Everyman Hampstead",
    chain: "everyman",
    region: "north-west",
    neighbourhood: "Hampstead",
    sources: { clusterflick: "everymancinema.com-hampstead" },
    listingsSource: "clusterflick",
  },
  // Camden
  {
    slug: "everyman-kings-cross",
    name: "Everyman King's Cross",
    chain: "everyman",
    region: "central",
    neighbourhood: "King's Cross",
    sources: { clusterflick: "everymancinema.com-kings-cross" },
    listingsSource: "clusterflick",
  },
  // Westminster
  {
    slug: "everyman-maida-vale",
    name: "Everyman Maida Vale",
    chain: "everyman",
    region: "west",
    neighbourhood: "Maida Vale",
    sources: { clusterflick: "everymancinema.com-maida-vale" },
    listingsSource: "clusterflick",
  },
  // Haringey
  {
    slug: "everyman-muswell-hill",
    name: "Everyman Muswell Hill",
    chain: "everyman",
    region: "north",
    neighbourhood: "Muswell Hill",
    sources: { clusterflick: "everymancinema.com-muswell-hill" },
    listingsSource: "clusterflick",
  },
  // Camden
  {
    slug: "everyman-on-the-canal",
    name: "Everyman on the Canal at King's Cross",
    chain: "everyman",
    region: "central",
    neighbourhood: "King's Cross",
    sources: {
      clusterflick: "everymancinema.com-everyman-on-the-canal-at-kings-cross",
    },
    listingsSource: "clusterflick",
  },
  // Islington
  {
    slug: "everyman-screen-on-the-green",
    name: "Everyman Screen on the Green",
    chain: "everyman",
    region: "central",
    neighbourhood: "Islington",
    sources: { clusterflick: "everymancinema.com-screen-on-the-green" },
    listingsSource: "clusterflick",
  },
  // Newham
  {
    slug: "everyman-stratford-international",
    name: "Everyman Stratford International",
    chain: "everyman",
    region: "east",
    neighbourhood: "Stratford",
    sources: { clusterflick: "everymancinema.com-stratford-international" },
    listingsSource: "clusterflick",
  },
  // Westminster
  {
    slug: "everyman-the-whiteley",
    name: "Everyman at The Whiteley",
    chain: "everyman",
    region: "west",
    neighbourhood: "Bayswater",
    sources: { clusterflick: "everymancinema.com-the-whiteley" },
    listingsSource: "clusterflick",
  },
  // Ealing
  {
    slug: "odeon-acton",
    name: "ODEON Luxe Acton",
    chain: "odeon",
    region: "west",
    neighbourhood: "Acton",
    sources: { clusterflick: "odeon.co.uk-acton" },
    listingsSource: "clusterflick",
  },
  // Bromley. Added by hand: present in Clusterflick's index on 2026-11-30
  // (BR3 1DY, verified London via postcodes.io) but missing on 2026-12-01.
  // Ingestion skips it with a warning until it reappears (ADR 0003).
  {
    slug: "odeon-beckenham",
    name: "ODEON Beckenham",
    chain: "odeon",
    region: "south-east",
    neighbourhood: "Beckenham",
    sources: { clusterflick: "odeon.co.uk-beckenham" },
    listingsSource: "clusterflick",
  },
  // Greenwich
  {
    slug: "odeon-greenwich",
    name: "ODEON Greenwich",
    chain: "odeon",
    region: "south-east",
    neighbourhood: "Greenwich",
    sources: { clusterflick: "odeon.co.uk-greenwich" },
    listingsSource: "clusterflick",
  },
  // Westminster
  {
    slug: "odeon-haymarket",
    name: "ODEON Luxe Haymarket",
    chain: "odeon",
    region: "central",
    neighbourhood: "Haymarket",
    sources: { clusterflick: "odeon.co.uk-haymarket" },
    listingsSource: "clusterflick",
  },
  // Islington
  {
    slug: "odeon-holloway",
    name: "ODEON Luxe Holloway",
    chain: "odeon",
    region: "north",
    neighbourhood: "Holloway",
    sources: { clusterflick: "odeon.co.uk-holloway" },
    listingsSource: "clusterflick",
  },
  // Islington
  {
    slug: "odeon-islington",
    name: "ODEON Luxe & Dine Islington",
    chain: "odeon",
    region: "central",
    neighbourhood: "Islington",
    sources: { clusterflick: "odeon.co.uk-islington" },
    listingsSource: "clusterflick",
  },
  // Kingston upon Thames
  {
    slug: "odeon-kingston",
    name: "ODEON Kingston",
    chain: "odeon",
    region: "south-west",
    neighbourhood: "Kingston",
    sources: { clusterflick: "odeon.co.uk-kingston" },
    listingsSource: "clusterflick",
  },
  // Enfield
  {
    slug: "odeon-lee-valley",
    name: "ODEON Luxe Lee Valley",
    chain: "odeon",
    region: "north",
    neighbourhood: "Edmonton",
    sources: { clusterflick: "odeon.co.uk-lee-valley" },
    listingsSource: "clusterflick",
  },
  // Westminster
  {
    slug: "odeon-leicester-square",
    name: "ODEON Luxe Leicester Square",
    chain: "odeon",
    region: "central",
    neighbourhood: "Leicester Square",
    sources: { clusterflick: "odeon.co.uk-leicester-square" },
    listingsSource: "clusterflick",
  },
  // Bromley
  {
    slug: "odeon-orpington",
    name: "ODEON Orpington",
    chain: "odeon",
    region: "south-east",
    neighbourhood: "Orpington",
    sources: { clusterflick: "odeon.co.uk-orpington" },
    listingsSource: "clusterflick",
  },
  // Wandsworth
  {
    slug: "odeon-putney",
    name: "ODEON Luxe Putney",
    chain: "odeon",
    region: "south-west",
    neighbourhood: "Putney",
    sources: { clusterflick: "odeon.co.uk-putney" },
    listingsSource: "clusterflick",
  },
  // Richmond upon Thames
  {
    slug: "odeon-richmond",
    name: "ODEON Richmond",
    chain: "odeon",
    region: "west",
    neighbourhood: "Richmond",
    sources: { clusterflick: "odeon.co.uk-richmond" },
    listingsSource: "clusterflick",
  },
  // Redbridge
  {
    slug: "odeon-south-woodford",
    name: "ODEON South Woodford",
    chain: "odeon",
    region: "east",
    neighbourhood: "South Woodford",
    sources: { clusterflick: "odeon.co.uk-south-woodford" },
    listingsSource: "clusterflick",
  },
  // Lambeth
  {
    slug: "odeon-streatham",
    name: "ODEON Streatham",
    chain: "odeon",
    region: "south-west",
    neighbourhood: "Streatham",
    sources: { clusterflick: "odeon.co.uk-streatham" },
    listingsSource: "clusterflick",
  },
  // Camden
  {
    slug: "odeon-swiss-cottage",
    name: "ODEON Luxe Swiss Cottage",
    chain: "odeon",
    region: "north-west",
    neighbourhood: "Swiss Cottage",
    sources: { clusterflick: "odeon.co.uk-swiss-cottage" },
    listingsSource: "clusterflick",
  },
  // Camden
  {
    slug: "odeon-tottenham-court-road",
    name: "ODEON Tottenham Court Road",
    chain: "odeon",
    region: "central",
    neighbourhood: "Tottenham Court Road",
    sources: { clusterflick: "odeon.co.uk-tottenham-court-road" },
    listingsSource: "clusterflick",
  },
  // Hillingdon
  {
    slug: "odeon-uxbridge",
    name: "ODEON Luxe Uxbridge",
    chain: "odeon",
    region: "west",
    neighbourhood: "Uxbridge",
    sources: { clusterflick: "odeon.co.uk-uxbridge" },
    listingsSource: "clusterflick",
  },
  // Westminster
  {
    slug: "odeon-west-end",
    name: "ODEON Luxe West End",
    chain: "odeon",
    region: "central",
    neighbourhood: "Leicester Square",
    sources: { clusterflick: "odeon.co.uk-west-end" },
    listingsSource: "clusterflick",
  },
  // Merton
  {
    slug: "odeon-wimbledon",
    name: "ODEON Wimbledon",
    chain: "odeon",
    region: "south-west",
    neighbourhood: "Wimbledon",
    sources: { clusterflick: "odeon.co.uk-wimbledon" },
    listingsSource: "clusterflick",
  },
  // Westminster
  {
    slug: "picturehouse-central",
    name: "Picturehouse Central",
    chain: "picturehouse",
    region: "central",
    neighbourhood: "Piccadilly Circus",
    sources: { clusterflick: "picturehouses.com-central" },
    listingsSource: "clusterflick",
  },
  // Lambeth
  {
    slug: "picturehouse-clapham",
    name: "Clapham Picturehouse",
    chain: "picturehouse",
    region: "south-west",
    neighbourhood: "Clapham",
    sources: { clusterflick: "picturehouses.com-clapham" },
    listingsSource: "clusterflick",
  },
  // Haringey
  {
    slug: "picturehouse-crouch-end",
    name: "Crouch End Picturehouse",
    chain: "picturehouse",
    region: "north",
    neighbourhood: "Crouch End",
    sources: { clusterflick: "picturehouses.com-crouch-end" },
    listingsSource: "clusterflick",
  },
  // Ealing
  {
    slug: "picturehouse-ealing",
    name: "Ealing Picturehouse",
    chain: "picturehouse",
    region: "west",
    neighbourhood: "Ealing",
    sources: { clusterflick: "picturehouses.com-ealing" },
    listingsSource: "clusterflick",
  },
  // Southwark
  {
    slug: "picturehouse-east-dulwich",
    name: "East Dulwich Picturehouse & Cafe",
    chain: "picturehouse",
    region: "south-east",
    neighbourhood: "East Dulwich",
    sources: { clusterflick: "picturehouses.com-east-dulwich" },
    listingsSource: "clusterflick",
  },
  // Islington
  {
    slug: "picturehouse-finsbury-park",
    name: "Finsbury Park Picturehouse",
    chain: "picturehouse",
    region: "north",
    neighbourhood: "Finsbury Park",
    sources: { clusterflick: "picturehouses.com-finsbury-park" },
    listingsSource: "clusterflick",
  },
  // Greenwich
  {
    slug: "picturehouse-greenwich",
    name: "Greenwich Picturehouse",
    chain: "picturehouse",
    region: "south-east",
    neighbourhood: "Greenwich",
    sources: { clusterflick: "picturehouses.com-greenwich" },
    listingsSource: "clusterflick",
  },
  // Hackney
  {
    slug: "picturehouse-hackney",
    name: "Hackney Picturehouse",
    chain: "picturehouse",
    region: "east",
    neighbourhood: "Hackney",
    sources: { clusterflick: "picturehouses.com-hackney" },
    listingsSource: "clusterflick",
  },
  // Kensington and Chelsea
  {
    slug: "picturehouse-the-gate",
    name: "The Gate Picturehouse",
    chain: "picturehouse",
    region: "west",
    neighbourhood: "Notting Hill",
    sources: { clusterflick: "picturehouses.com-the-gate" },
    listingsSource: "clusterflick",
  },
  // Lambeth
  {
    slug: "picturehouse-the-ritzy",
    name: "The Ritzy Picturehouse",
    chain: "picturehouse",
    region: "south-west",
    neighbourhood: "Brixton",
    sources: { clusterflick: "picturehouses.com-the-ritzy" },
    listingsSource: "clusterflick",
  },
  // Lambeth
  {
    slug: "picturehouse-west-norwood",
    name: "West Norwood Library & Picturehouse",
    chain: "picturehouse",
    region: "south-east",
    neighbourhood: "West Norwood",
    sources: { clusterflick: "picturehouses.com-west-norwood" },
    listingsSource: "clusterflick",
  },
  // Westminster
  {
    slug: "prince-charles-cinema",
    name: "The Prince Charles Cinema",
    chain: null,
    region: "central",
    neighbourhood: "Leicester Square",
    sources: { clusterflick: "princecharlescinema.com" },
    listingsSource: "clusterflick",
  },
  // Bromley
  {
    slug: "vue-bromley",
    name: "Vue Bromley",
    chain: "vue",
    region: "south-east",
    neighbourhood: "Bromley",
    sources: { clusterflick: "myvue.com-bromley" },
    listingsSource: "clusterflick",
  },
  // Croydon
  {
    slug: "vue-croydon-purley-way",
    name: "Vue Croydon Purley Way",
    chain: "vue",
    region: "south-west",
    neighbourhood: "Croydon",
    sources: { clusterflick: "myvue.com-croydon-purley-way" },
    listingsSource: "clusterflick",
  },
  // Barking and Dagenham
  {
    slug: "vue-dagenham",
    name: "Vue Dagenham",
    chain: "vue",
    region: "east",
    neighbourhood: "Dagenham",
    sources: { clusterflick: "myvue.com-dagenham" },
    listingsSource: "clusterflick",
  },
  // Greenwich
  {
    slug: "vue-eltham",
    name: "Vue Eltham",
    chain: "vue",
    region: "south-east",
    neighbourhood: "Eltham",
    sources: { clusterflick: "myvue.com-eltham" },
    listingsSource: "clusterflick",
  },
  // Camden
  {
    slug: "vue-finchley-road",
    name: "Vue Finchley Road",
    chain: "vue",
    region: "north-west",
    neighbourhood: "Finchley Road",
    sources: { clusterflick: "myvue.com-finchley-road" },
    listingsSource: "clusterflick",
  },
  // Hammersmith and Fulham
  {
    slug: "vue-fulham-broadway",
    name: "Vue Fulham Broadway",
    chain: "vue",
    region: "south-west",
    neighbourhood: "Fulham Broadway",
    sources: { clusterflick: "myvue.com-fulham-broadway" },
    listingsSource: "clusterflick",
  },
  // Harrow
  {
    slug: "vue-harrow",
    name: "Vue Harrow",
    chain: "vue",
    region: "north-west",
    neighbourhood: "Harrow",
    sources: { clusterflick: "myvue.com-harrow" },
    listingsSource: "clusterflick",
  },
  // Islington
  {
    slug: "vue-islington",
    name: "Vue Islington",
    chain: "vue",
    region: "central",
    neighbourhood: "Islington",
    sources: { clusterflick: "myvue.com-islington" },
    listingsSource: "clusterflick",
  },
  // Westminster
  {
    slug: "vue-leicester-square",
    name: "Vue West End",
    chain: "vue",
    region: "central",
    neighbourhood: "Leicester Square",
    sources: { clusterflick: "myvue.com-leicester-square" },
    listingsSource: "clusterflick",
  },
  // Barnet
  {
    slug: "vue-north-finchley",
    name: "Vue North Finchley",
    chain: "vue",
    region: "north",
    neighbourhood: "North Finchley",
    sources: { clusterflick: "myvue.com-north-finchley" },
    listingsSource: "clusterflick",
  },
  // Westminster
  {
    slug: "vue-piccadilly",
    name: "Vue Piccadilly",
    chain: "vue",
    region: "central",
    neighbourhood: "Piccadilly",
    sources: { clusterflick: "myvue.com-piccadilly" },
    listingsSource: "clusterflick",
  },
  // Havering
  {
    slug: "vue-romford",
    name: "Vue Romford",
    chain: "vue",
    region: "east",
    neighbourhood: "Romford",
    sources: { clusterflick: "myvue.com-romford" },
    listingsSource: "clusterflick",
  },
  // Hammersmith and Fulham
  {
    slug: "vue-westfield",
    name: "Vue Westfield London",
    chain: "vue",
    region: "west",
    neighbourhood: "Shepherd's Bush",
    sources: { clusterflick: "myvue.com-westfield" },
    listingsSource: "clusterflick",
  },
  // Newham
  {
    slug: "vue-westfield-stratford-city",
    name: "Vue Westfield Stratford",
    chain: "vue",
    region: "east",
    neighbourhood: "Stratford",
    sources: { clusterflick: "myvue.com-westfield-stratford-city" },
    listingsSource: "clusterflick",
  },
  // Haringey
  {
    slug: "vue-wood-green",
    name: "Vue Wood Green",
    chain: "vue",
    region: "north",
    neighbourhood: "Wood Green",
    sources: { clusterflick: "myvue.com-wood-green" },
    listingsSource: "clusterflick",
  },
];
