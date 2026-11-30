/**
 * Presentation formats (`screenings.formats`), e.g. "imax" or "35mm".
 *
 * Formats are open-ended (sources add new ones), so the database stores
 * whatever id the source uses, and this list only provides nicer labels for
 * the ones we know. Unknown formats still display, using their id.
 */
const FORMAT_LABELS: Record<string, string> = {
  imax: "IMAX",
  "imax-70mm": "IMAX 70mm",
  "4dx": "4DX",
  screenx: "ScreenX",
  "dolby-cinema": "Dolby Cinema",
  "3d": "3D",
  "70mm": "70mm",
  "35mm": "35mm",
  "16mm": "16mm",
};

export function formatLabel(id: string): string {
  return FORMAT_LABELS[id] ?? id.toUpperCase();
}
