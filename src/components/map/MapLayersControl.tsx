// Desktop "Map layers" dropdown, top-right of the map. Holds what the old
// filter column called "Point Type" (which layers are drawn) plus the DDP
// choropleth toggle. Below 1025px those controls stay in MapFilters.
//
// DDP sits under its own "Official data" heading with a note, so it reads as a
// separate dataset from the LUCE layers above it — see "Data sources" in
// CLAUDE.md.
import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Layers } from "lucide-react";
import { MarkerIcon, type MarkerKind } from "./Legend";

interface MapLayersControlProps {
  showReports: boolean;
  showPOIs: boolean;
  showFlockCameras: boolean;
  showTownStats: boolean;
  onToggleLayer: (layer: "events" | "pois" | "flock", on: boolean) => void;
  setShowTownStats: (on: boolean) => void;
}

const row =
  "flex cursor-pointer items-center gap-2.5 py-1 text-sm text-fg [&_input]:size-4 [&_input]:cursor-pointer [&_input]:accent-brand-primary";

const MapLayersControl: React.FC<MapLayersControlProps> = ({
  showReports,
  showPOIs,
  showFlockCameras,
  showTownStats,
  onToggleLayer,
  setShowTownStats,
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const layers: {
    key: "events" | "pois" | "flock";
    kind: MarkerKind;
    label: string;
    on: boolean;
  }[] = [
    { key: "events", kind: "abduction", label: "Reports (abductions + sightings)", on: showReports },
    { key: "pois", kind: "poi", label: "Places of interest", on: showPOIs },
    { key: "flock", kind: "flock", label: "Flock cameras", on: showFlockCameras },
  ];

  return (
    <div ref={ref} className="absolute top-4 right-4 z-[1500] flex flex-col items-end gap-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-surface-muted bg-white px-3.5 py-2 text-sm font-semibold text-brand-primary shadow-[0_2px_8px_rgba(0,0,0,0.12)] hover:bg-surface-subtle"
      >
        <Layers size={15} /> Map layers
        <ChevronDown size={15} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Map layers"
          className="w-[22rem] rounded-xl border border-surface-muted bg-white p-4 shadow-popup"
        >
          <div className="text-base font-bold text-brand-primary">Map layers</div>
          <div className="mb-1.5 text-xs text-fg-muted">LUCE reports &amp; places</div>
          {layers.map((l) => (
            <label key={l.key} className={row}>
              <input
                type="checkbox"
                checked={l.on}
                onChange={(e) => onToggleLayer(l.key, e.target.checked)}
              />
              <MarkerIcon kind={l.kind} size={12} />
              {l.label}
            </label>
          ))}
          <hr className="my-3 border-0 border-t border-surface-muted" />
          <div className="mb-1.5 text-xs text-fg-muted">Official data</div>
          <label className={row}>
            <input
              type="checkbox"
              checked={showTownStats}
              onChange={(e) => setShowTownStats(e.target.checked)}
            />
            Deportation statistics by town
          </label>
          <p className="mt-1.5 mb-0 text-xs leading-snug text-fg-muted">
            From the Deportation Data Project (DDP) — government numbers,
            separate from LUCE&rsquo;s verified reports.
          </p>
        </div>
      )}
    </div>
  );
};

export default MapLayersControl;
