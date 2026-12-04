// LUCE palette for code that can't read CSS variables (OpenLayers styles,
// canvas). Mirrors the :root tokens in src/app/globals.css, which mirror the
// Figma "Wireframe Colors → LUCE" variables — change all three together.
//
// The DDP choropleth ramp (getTownColor in OLMap.tsx) and the DDP card colours
// (--color-ddp in globals.css) are deliberately not here: they mark DDP data,
// not LUCE branding.

export const BRAND_PRIMARY = "#511f72";
export const ACCENT_HIGHLIGHT = "#fccd47";

export const MARKER_COLORS = {
  abduction: "#f76a2b",
  sighting: "#fccd47",
  poi: "#cdaddc",
  flock: "#511f72",
  outline: "#511f72",
} as const;

// brand-primary at a given opacity, for fills and strokes that need alpha.
export const brandPrimaryAlpha = (alpha: number) =>
  `rgba(81, 31, 114, ${alpha})`;
