import {
  Style,
  Circle as CircleStyle,
  Fill,
  Stroke,
  Icon,
} from "ol/style";
import {
  ACCENT_HIGHLIGHT,
  MARKER_COLORS,
  brandPrimaryAlpha,
} from "@/constants/palette";

const pointRadius = 7;

// One colour for every "this is the thing you selected" ring — report points,
// POIs, Flock cameras, secure-location circles and cluster bubbles alike.
// Kept as a single exported constant so the point rings and OLMap's
// cluster-bubble ring can't drift apart.
//
// accent/highlight from the LUCE palette, which the Figma assigns to
// "Selected marker ring". It is the same yellow as the sighting marker; the
// ring sits a few px outside the marker, so the gap keeps the two apart.
export const SELECTION_COLOR = ACCENT_HIGHLIGHT;

const highlight = new Style({
  image: new CircleStyle({
    radius: pointRadius + 16, // slightly larger than base
    fill: new Fill({ color: "rgba(0,0,0,0)" }), // transparent fill
    stroke: new Stroke({
      color: SELECTION_COLOR,
      width: 4,
    }),
  }),
});

// Smaller highlight ring used only when the selected point is part of a
// fully-coincident-coordinate cluster's spiral expansion (see OLMap.tsx's
// spiralExpansionActiveRef) — spiral-expanded points can be as little as
// ~35px apart, so the normal 50px-diameter ring above would overlap
// neighboring points. See MOBILEVIEWIMPROVEMENT.md item #14.
const highlightTight = new Style({
  image: new CircleStyle({
    radius: pointRadius + 3, // ~10px
    fill: new Fill({ color: "rgba(0,0,0,0)" }),
    stroke: new Stroke({
      color: SELECTION_COLOR,
      width: 2,
    }),
  }),
});

const highlightCircle = new Style({
  stroke: new Stroke({
    color: SELECTION_COLOR,
    width: 5,
  }),
  fill: new Fill({
    color: "rgba(0,0,0,0)", // transparent fill
  }),
});

// Arrests
const arrestCircleStyle = new Style({
  fill: new Fill({
    color: "rgba(247, 106, 43, 0.5)",
  }),
  stroke: new Stroke({
    color: "black",
    width: 1,
  }),
});

// Presence (Sightings)
const presenceStyle = new Style({
  image: new CircleStyle({
    radius: pointRadius,
    fill: new Fill({
      color: MARKER_COLORS.sighting,
    }),
    stroke: new Stroke({
      color: "black",
      width: 1.5,
    }),
  }),
});

const presenceCircleStyle = new Style({
  fill: new Fill({
    color: "rgba(252, 205, 71, 0.5)",
  }),
  stroke: new Stroke({
    color: "black",
    width: 1,
  }),
});

// Attempted Arrests
const atttemptedStyle = new Style({
  image: new CircleStyle({
    radius: pointRadius,
    fill: new Fill({
      color: "rgb(255, 143, 6)",
    }),
    stroke: new Stroke({
      color: "black",
      width: 1.5,
    }),
  }),
});

const attemptedCircleStyle = new Style({
  fill: new Fill({
    color: "rgba(255, 143, 6, 0.5)",
  }),
  stroke: new Stroke({
    color: "black",
    width: 1,
  }),
});

// Other
const otherStyle = new Style({
  image: new CircleStyle({
    radius: pointRadius,
    fill: new Fill({
      color: "rgb(11, 37, 209)",
    }),
    stroke: new Stroke({
      color: "black",
      width: 1.5,
    }),
  }),
});

const otherCircleStyle = new Style({
  fill: new Fill({
    color: "rgba(11, 37, 209, 0.6)",
  }),
  stroke: new Stroke({
    color: "black",
    width: 1,
  }),
});

// Place of Interest (POI)
const poiStyle = new Style({
  image: new CircleStyle({
    radius: pointRadius,
    fill: new Fill({
      color: MARKER_COLORS.poi,
    }),
    stroke: new Stroke({
      color: "black",
      width: 1.5,
    }),
  }),
});

// POI icon style: lavender ring, purple disc, landmark icon
const poiIconStyle = [
  new Style({
    image: new CircleStyle({
      radius: pointRadius + 12,
      fill: new Fill({ color: MARKER_COLORS.poi }),
    }),
  }),
  new Style({
    image: new CircleStyle({
      radius: pointRadius + 9,
      fill: new Fill({ color: MARKER_COLORS.outline }),
    }),
  }),
  new Style({
    image: new Icon({
      src: "/map-icons/landmark-icon.svg",
      scale: 0.9,
    }),
  }),
];

const poiHighlight = new Style({
  image: new CircleStyle({
    radius: pointRadius + 16,
    fill: new Fill({ color: "rgba(0,0,0,0)" }),
    stroke: new Stroke({
      color: SELECTION_COLOR,
      width: 4,
    }),
  }),
});

// See highlightTight above — same rationale, for POI markers.
const poiHighlightTight = new Style({
  image: new CircleStyle({
    radius: pointRadius + 3,
    fill: new Fill({ color: "rgba(0,0,0,0)" }),
    stroke: new Stroke({
      color: SELECTION_COLOR,
      width: 2,
    }),
  }),
});

// Abduction icon: orange ring, purple disc, cuff icon
const arrestIconStyle = [
  new Style({
    image: new CircleStyle({
      radius: pointRadius + 12,
      fill: new Fill({ color: MARKER_COLORS.abduction }),
      // stroke: new Stroke({ color: "black", width: 1.5 }),
    }),
  }),
  new Style({
    image: new CircleStyle({
      radius: pointRadius + 9,
      fill: new Fill({ color: MARKER_COLORS.outline }),
      // stroke: new Stroke({ color: "black", width: 5 }),
    }),
  }),
  new Style({
    image: new Icon({
      src: "/map-icons/cuff-icon.png",
      scale: 0.018,
    }),
  }),
];

// Sighting icon: yellow ring, purple disc, eye icon
const presenceIconStyle = [
  new Style({
    image: new CircleStyle({
      radius: pointRadius + 12,
      fill: new Fill({ color: MARKER_COLORS.sighting }),
      // stroke: new Stroke({ color: "black", width: 5 }),
    }),
  }),
  new Style({
    image: new CircleStyle({
      radius: pointRadius + 9,
      fill: new Fill({ color: MARKER_COLORS.outline }),
      // stroke: new Stroke({ color: "black", width: 4 }),
    }),
  }),
  new Style({
    image: new Icon({
      src: "/map-icons/eye2-icon.png",
      scale: 0.018,
    }),
  }),
];

// Sample icon for attempted with orange circle background
const attemptedIconStyle = [
  new Style({
    image: new CircleStyle({
      radius: pointRadius + 12,
      fill: new Fill({ color: MARKER_COLORS.sighting }),
      // stroke: new Stroke({ color: "black", width: 5 }),
    }),
  }),
  new Style({
    image: new CircleStyle({
      radius: pointRadius + 9,
      fill: new Fill({ color: MARKER_COLORS.outline }),
    }),
  }),
  new Style({
    image: new Icon({
      src: "/map-icons/broken-icon.png",
      scale: 0.018,
    }),
  }),
];

// Flock camera icon: purple ring and disc, camera icon
const flockCameraIconStyle = [
  new Style({
    image: new CircleStyle({
      radius: pointRadius + 12,
      fill: new Fill({ color: MARKER_COLORS.flock }),
    }),
  }),
  new Style({
    image: new CircleStyle({
      radius: pointRadius + 9,
      fill: new Fill({ color: MARKER_COLORS.outline }),
    }),
  }),
  new Style({
    image: new Icon({
      src: "/map-icons/camera-icon.svg",
      scale: 0.9,
    }),
  }),
];

const flockCameraHighlight = new Style({
  image: new CircleStyle({
    radius: pointRadius + 16,
    fill: new Fill({ color: "rgba(0,0,0,0)" }),
    stroke: new Stroke({
      color: SELECTION_COLOR,
      width: 4,
    }),
  }),
});

// See highlightTight above — same rationale, for Flock Camera markers.
const flockCameraHighlightTight = new Style({
  image: new CircleStyle({
    radius: pointRadius + 3,
    fill: new Fill({ color: "rgba(0,0,0,0)" }),
    stroke: new Stroke({
      color: SELECTION_COLOR,
      width: 2,
    }),
  }),
});

// Secure location styles
//
// A small shield badge on the top-right edge of a protected report's marker.
// shield-icon.svg must keep its width/height (24x24): without them the browser
// sizes an SVG image at 150x150, which drew this as a ~52px black blob, and
// its colours are explicit because an SVG loaded as an image has no CSS colour
// for currentColor to inherit.
const secureBadgeSize = 16;
// Badge centre, in px from the marker centre: on the outer ring (radius
// pointRadius + 12) at 45 degrees.
const secureBadgeOffset = 14;
const secureOverlayStyle = new Style({
  image: new Icon({
    src: "/map-icons/shield-icon.svg",
    scale: secureBadgeSize / 24,
    // Anchor fractions outside 0..1 place the icon away from the point:
    // these put its centre secureBadgeOffset px right of and above it.
    anchor: [
      0.5 - secureBadgeOffset / secureBadgeSize,
      0.5 + secureBadgeOffset / secureBadgeSize,
    ],
  }),
});

const secureCircleStyle = new Style({
  fill: new Fill({
    color: brandPrimaryAlpha(0.15),
  }),
  stroke: new Stroke({
    color: brandPrimaryAlpha(0.5),
    width: 2,
    lineDash: [8, 4],
  }),
});

export const styles = {
  // Abduction reuses the red/cuff icon previously used for "Arrest"; Sighting
  // reuses the yellow/eye icon previously used for "Presence". The old
  // arrest/presence/attempted/other keys are kept below only so nothing
  // throws if stale data still carries a legacy Activity value.
  abduction: arrestIconStyle,
  abductionCircle: arrestCircleStyle,
  sighting: presenceIconStyle,
  sightingCircle: presenceCircleStyle,
  arrest: arrestIconStyle,
  arrestCircle: arrestCircleStyle,
  arrestIcon: arrestIconStyle,
  presence: presenceIconStyle,
  presenceCircle: presenceCircleStyle,
  attempted: attemptedIconStyle,
  attemptedCircle: attemptedCircleStyle,
  other: otherStyle,
  otherCircle: otherCircleStyle,
  poi: poiIconStyle,
  poiIcon: poiIconStyle,
  poiHighlight: poiHighlight,
  poiHighlightTight: poiHighlightTight,
  flockCamera: flockCameraIconStyle,
  flockCameraIcon: flockCameraIconStyle,
  flockCameraHighlight: flockCameraHighlight,
  flockCameraHighlightTight: flockCameraHighlightTight,
  highlight: highlight,
  highlightTight: highlightTight,
  highlightCircle: highlightCircle,
  secureOverlay: secureOverlayStyle,
  secureCircle: secureCircleStyle,
};
